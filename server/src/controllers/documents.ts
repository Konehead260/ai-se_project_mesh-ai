import type { Request, Response } from 'express';
import Document from '../models/document.js';
import { chunkText } from '../utils/chunk.js';
import { readFileSync, unlinkSync } from 'fs';
import { PDFParse } from 'pdf-parse';
import Chunk from '../models/chunk.js';
import { createEmbedding } from '../utils/embeddings.js';
import { getCacheValue, setCacheValue, deleteCacheValue } from '../utils/cache.js';

export const uploadDocument = async (req: Request, res: Response) => {
 if (!req.file) {
   res.status(400).send({
     success: false,
     data: null,
     error: { message: 'File is required' },
   });
   return;
 }

   // Parse the file
  const buffer = readFileSync(req.file.path);
   const pdfHeaderOffset = buffer.indexOf('%PDF-');
   if (pdfHeaderOffset < 0 || pdfHeaderOffset > 1024) {
     unlinkSync(req.file.path);
     res.status(400).json({
       success: false,
       data: null,
       error: { message: 'Only valid PDF files are allowed' },
     });
     return;
   }

  const parser = new PDFParse({ data: buffer });
  const { text } = await parser.getText();
  
  // Chunk the text
  const chunks = chunkText(text);
 

 // Extract the title from the body, or req.file.originalname
 const title = req.body.title || req.file.originalname;

 // Create a Document document. See the models/document.ts
 const document = await Document.create({
   title,
   fileName: req.file.originalname,
   userId: req.user!.userId,
 });

deleteCacheValue(`documents-list:${req.user!.userId}`);

 await Promise.all(
  chunks.map(async (text) => {
    const embedding = await createEmbedding(text);
    return Chunk.create({ documentId: document._id, text, embedding });
  })
);

 res.status(201).send({
   success: true,
   data: document,
   error: null,
 });
};

export const getDocuments = async(req: Request, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const cacheKey = `documents-list:${userId}`;
  const cached = getCacheValue(cacheKey);

    if (cached) {
    res.status(200).json({
    success: true,
    data: cached,
    error: null
  });
    return;
  }

  const documents = await Document.find({ userId });

   const responseData = { data: documents };
  setCacheValue(cacheKey, responseData, 30 * 1000);

  res.status(200).json({
    success: true,
    data: responseData,
    error: null
  });
};

export const fetchDocument = (req: Request, res: Response): void => {
  const { id } = req.params;
  res.status(200).json({
    success: true,
    data: {
      id
    },
    error: null
  });
};

export const deleteDocument = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { id } = req.params;
  const document = await Document.findOneAndDelete({
    _id: id,
    userId: req.user!.userId,
  });

  if (!document) {
    res.status(404).json({
      success: false,
      data: null,
      error: { message: 'Document not found' },
    });
    return;
  }

  await Chunk.deleteMany({ documentId: document._id });

deleteCacheValue(`documents-list:${req.user!.userId}`);

  res.status(204).send();
};

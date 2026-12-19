import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCUMENT_EXTENSIONS } from './remark-document-embed.js';

const UPLOADS_REL_DIR = path.join('src', 'assets', 'images', 'uploads');

const MIME_TYPES = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.odt': 'application/vnd.oasis.opendocument.text',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.csv': 'text/csv; charset=utf-8',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.odp': 'application/vnd.oasis.opendocument.presentation',
};

function isDocumentPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return DOCUMENT_EXTENSIONS.includes(ext);
}

function collectDocuments(rootDir, currentDir = rootDir, results = []) {
  if (!fs.existsSync(currentDir)) return results;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectDocuments(rootDir, fullPath, results);
    } else if (entry.isFile() && isDocumentPath(entry.name)) {
      results.push({
        fullPath,
        relPath: path.relative(rootDir, fullPath),
      });
    }
  }
  return results;
}

/**
 * Astro integration that ensures any document files (PDF, Office, etc.)
 * accidentally uploaded into src/assets/images/uploads/ by the CMS are also
 * served under /documents/ in both dev and production builds.
 */
export default function syncUploadedDocs() {
  let rootPath = process.cwd();

  return {
    name: 'sync-uploaded-docs',
    hooks: {
      'astro:config:done'({ config }) {
        rootPath = fileURLToPath(config.root);
      },
      'astro:server:setup'({ server }) {
        const uploadsDir = path.resolve(rootPath, UPLOADS_REL_DIR);
        const publicDocsDir = path.resolve(rootPath, 'public', 'documents');

        server.middlewares.use((req, res, next) => {
          const urlPath = (req.url || '').split('?')[0];
          if (!urlPath.startsWith('/documents/')) return next();

          let relUrlPath;
          try {
            relUrlPath = decodeURIComponent(urlPath.slice('/documents/'.length));
          } catch {
            return next();
          }

          if (!isDocumentPath(relUrlPath)) return next();

          // Let public/documents/ take precedence if present
          const publicCandidate = path.resolve(publicDocsDir, relUrlPath);
          if (publicCandidate.startsWith(publicDocsDir + path.sep) && fs.existsSync(publicCandidate)) {
            return next();
          }

          const uploadCandidate = path.resolve(uploadsDir, relUrlPath);
          if (
            uploadCandidate.startsWith(uploadsDir + path.sep) &&
            fs.existsSync(uploadCandidate) &&
            fs.statSync(uploadCandidate).isFile()
          ) {
            const ext = path.extname(uploadCandidate).toLowerCase();
            res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
            fs.createReadStream(uploadCandidate).pipe(res);
            return;
          }

          next();
        });
      },
      'astro:build:done'({ dir, logger }) {
        const uploadsDir = path.resolve(rootPath, UPLOADS_REL_DIR);
        const outDocsDir = path.resolve(fileURLToPath(dir), 'documents');
        const docs = collectDocuments(uploadsDir);

        let copied = 0;
        for (const doc of docs) {
          const destPath = path.join(outDocsDir, doc.relPath);
          if (!fs.existsSync(destPath)) {
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            fs.copyFileSync(doc.fullPath, destPath);
            copied++;
          }
        }

        if (copied > 0) {
          logger.info(`Copied ${copied} uploaded document(s) from ${UPLOADS_REL_DIR} to dist/documents.`);
        }
      },
    },
  };
}

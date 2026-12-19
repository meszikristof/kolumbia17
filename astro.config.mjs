// @ts-check
import { defineConfig } from 'astro/config';
import remarkDocumentEmbed from './src/utils/remark-document-embed.js';
import syncUploadedDocs from './src/utils/astro-sync-uploaded-docs.js';

// https://astro.build/config
export default defineConfig({
  site: 'https://kolumbia17.hu',
  integrations: [syncUploadedDocs()],
  markdown: {
    remarkPlugins: [
      [remarkDocumentEmbed, { site: 'https://kolumbia17.hu' }],
    ],
  },
});

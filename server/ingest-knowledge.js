import "dotenv/config";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { getPineconeVectorStore } from "./vectorstore.js";

const knowledgeDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "knowledge-base");
const supportedExtensions = new Set([".md", ".txt"]);

async function collectKnowledgeFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const filePath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectKnowledgeFiles(filePath)));
    } else if (entry.isFile() && supportedExtensions.has(extname(entry.name).toLowerCase())) {
      files.push(filePath);
    }
  }

  return files;
}

async function ingestKnowledgeBase() {
  await mkdir(knowledgeDirectory, { recursive: true });
  const files = await collectKnowledgeFiles(knowledgeDirectory);
  if (files.length === 0) {
    throw new Error(
      "Add at least one .md or .txt HR document to server/knowledge-base before ingesting."
    );
  }

  const documents = [];
  for (const filePath of files) {
    const pageContent = await readFile(filePath, "utf8");
    if (pageContent.trim()) {
      documents.push(
        new Document({
          pageContent,
          metadata: { source: relative(knowledgeDirectory, filePath).split(sep).join("/") },
        })
      );
    }
  }

  if (documents.length === 0) {
    throw new Error("The HR knowledge files are empty; add content before ingesting.");
  }

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 150,
  });
  const chunks = await splitter.splitDocuments(documents);
  const vectorStore = await getPineconeVectorStore();
  await vectorStore.addDocuments(chunks);

  console.log(
    `Added ${chunks.length} HR knowledge chunks from ${documents.length} files to Pinecone.`
  );
}

ingestKnowledgeBase().catch((error) => {
  console.error("Failed to ingest HR knowledge:", error);
  process.exitCode = 1;
});

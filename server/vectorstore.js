import { Pinecone } from "@pinecone-database/pinecone";
import { PineconeStore } from "@langchain/pinecone";
import { PineconeEmbeddings } from "@langchain/pinecone";

let vectorStoreInstance = null;

export async function getPineconeVectorStore() {
  if (vectorStoreInstance) return vectorStoreInstance;

  const { PINECONE_API_KEY, PINECONE_INDEX } = process.env;
  if (!PINECONE_API_KEY || !PINECONE_INDEX) {
    throw new Error("PINECONE_API_KEY and PINECONE_INDEX are required for knowledge retrieval.");
  }

  const pc = new Pinecone({ apiKey: PINECONE_API_KEY });
  const index = pc.Index(PINECONE_INDEX);

  const embeddings = new PineconeEmbeddings({ model: "llama-text-embed-v2" });

  vectorStoreInstance = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex: index,
  });

  return vectorStoreInstance;
}

export async function searchKnowledgeBase(query, limit = 4) {
  if (typeof query !== "string" || !query.trim()) {
    throw new Error("A non-empty query is required for knowledge retrieval.");
  }

  const vectorStore = await getPineconeVectorStore();
  const documents = await vectorStore.similaritySearch(query.trim(), limit);

  return documents.map((document) => ({
    source: typeof document.metadata?.source === "string" ? document.metadata.source : null,
    content: document.pageContent,
  }));
}

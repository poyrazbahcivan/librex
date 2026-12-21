import path from "node:path";

// Lazily loads the ONNX sentence-embedding model once per process (about 2 s, 23 MB, CPU only).
type Extractor = (t: string[], o: { pooling: "mean"; normalize: boolean }) => Promise<{ data: Float32Array; dims: number[] }>;
let loading: Promise<Extractor> | null = null;

export function getEmbedder(): Promise<Extractor> {
  if (!loading) {
    loading = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.cacheDir = process.env.LIBREX_MODELS ?? path.join(process.cwd(), "data", "models");
      env.allowRemoteModels = process.env.LIBREX_ALLOW_MODEL_DOWNLOAD === "1";
      const { EMBED_MODEL } = await import("./vectors");
      return (await pipeline("feature-extraction", EMBED_MODEL, { dtype: "q8" })) as unknown as Extractor;
    })();
    loading.catch(() => (loading = null));
  }
  return loading;
}

export async function embed(texts: string[]): Promise<Float32Array[]> {
  const fe = await getEmbedder();
  const out = await fe(texts, { pooling: "mean", normalize: true });
  const dim = out.dims[1];
  return texts.map((_, i) => out.data.slice(i * dim, (i + 1) * dim));
}

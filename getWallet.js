import "dotenv/config";
import { readFileSync } from "node:fs";
import { createKeyPairSignerFromBytes } from "@solana/kit";

async function main() {
  const keypairPath = process.env.SOLANA_SECRET_KEY;

  if (!keypairPath) {
    throw new Error("SOLANA_SECRET_KEY is missing from .env");
  }

  const secretArray = JSON.parse(
    readFileSync(keypairPath, "utf8")
  );

  const keypairBytes = new Uint8Array(secretArray);

  const signer = await createKeyPairSignerFromBytes(keypairBytes);

  console.log("CryptInfo Devnet Authority Address:");
  console.log(signer.address);
}

main().catch(console.error);
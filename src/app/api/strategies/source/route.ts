import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file") || "strategies.cpp";
  const ALLOWED = new Set(["strategies.cpp", "strategies.hpp", "trading_engine.hpp", "main.cpp", "Makefile"]);
  const safeName = ALLOWED.has(file) ? file : "strategies.cpp";

  const fullPath = path.join(process.cwd(), "cpp", safeName);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Source file not found" }, { status: 404 });
  }
  const code = fs.readFileSync(fullPath, "utf8");
  return NextResponse.json({ file: safeName, path: `cpp/${safeName}`, code });
}

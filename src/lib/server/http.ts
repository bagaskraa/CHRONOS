import { z } from "zod";
import type { StreamEvent } from "@/lib/agent/events";

const MAX_BODY_BYTES = 8 * 1024;

const ERRORS = {
  bukan_json: [415, "Permintaan harus berupa JSON."],
  asal_ditolak: [403, "Permintaan dari situs lain ditolak."],
  terlalu_besar: [413, "Permintaan terlalu besar."],
  tidak_valid: [400, "Isi permintaan tidak sesuai."],
  tujuan_kosong: [400, "Tulis dulu tujuan usahamu."],
  tujuan_terlalu_panjang: [400, "Tujuan paling banyak 300 karakter."],
  pesan_kosong: [400, "Tulis dulu pesanmu."],
  pesan_terlalu_panjang: [400, "Pesan paling banyak 300 karakter."],
  skenario_tidak_ada: [404, "Contoh usaha ini tidak ada."],
  kode_salah: [403, "Kode juri tidak cocok."],
  masih_berjalan: [409, "Masih ada proses yang berjalan di perangkat ini. Tunggu sampai selesai."],
  terlalu_sering: [429, "Terlalu banyak percobaan hari ini. Coba lagi besok."],
  tidak_ditemukan: [404, "Data ini tidak ditemukan."],
  sesi_diperlukan: [401, "Buka kembali sesi yang membuat usulan ini."],
  akses_persetujuan_ditolak: [403, "Sesi ini tidak dapat memutuskan usulan tersebut."],
  sudah_disetujui: [409, "Usulan ini sudah disetujui, jadi tidak bisa diubah lagi."],
  belum_ada_hasil: [409, "Belum ada hasil yang bisa dihitung ulang."],
  belum_ditolak: [409, "Usulan ini belum ditolak."],
  sudah_pernah_diganti: [409, "Agen hanya mengajukan satu pilihan lain setelah penolakan."],
  persetujuan_tidak_cocok: [409, "Persetujuan ini bukan untuk usulan yang sekarang. Muat ulang usulannya."],
  sudah_diputuskan: [409, "Usulan ini sudah diputuskan atau sudah diganti."],
  kedaluwarsa: [409, "Waktu persetujuan sudah habis. Jalankan ulang agennya."],
  melebihi_anggaran: [409, "Biayanya melebihi batas belanja bulan ini."],
  belum_disetujui: [403, "Tindakan ini belum disetujui."],
  sedang_dijalankan: [409, "Tindakan ini sedang dijalankan. Tunggu sebentar."],
  belum_dijalankan: [409, "Belum ada yang bisa dikembalikan."],
  sudah_dikembalikan: [409, "Tindakan ini sudah dikembalikan."],
  tidak_bisa_dibatalkan: [409, "Pesanan sudah dikirim pemasok, jadi tidak bisa dibatalkan."],
  sudah_diganti: [409, "Usulan ini sudah diganti. Lanjutkan dari hasil yang terbaru."],
  batas_terlalu_kecil: [409, "Batas biaya tidak boleh lebih kecil dari harga barangnya."],
  batas_melebihi_aturan: [409, "Batas biaya ini melebihi batas belanja di aturanmu."],
  bukan_tugas: [409, "Usulan ini tidak punya tugas."],
  tugas_sudah_selesai: [409, "Tugas ini sudah selesai, jadi tidak bisa dibatalkan."],
  bukan_sampel: [409, "Usulan ini tidak memesan barang."],
  data_berubah: [409, "Data usahanya sudah berganti sejak usulan ini dibuat. Jalankan agennya lagi."],
  khusus_contoh: [409, "Bulan berikutnya di data unggahan datang dari file barumu. Unggah file bulan itu."],
  bulan_habis: [409, "Contoh usaha ini sudah maju sejauh mungkin. Mulai ulang demonya."],
  terlalu_banyak_unggahan: [409, "Paling banyak lima usaha unggahan. Hapus salah satu dulu."],
  tunggu_sebentar: [429, "Terlalu cepat. Coba lagi satu menit lagi."],
  hanya_melihat: [403, "Akun ini hanya bisa melihat."],
  login_belum_diatur: [404, "Login belum tersedia."],
  login_salah: [401, "Email atau kata sandinya salah."],
  email_belum_dikonfirmasi: [403, "Buka dulu tautan konfirmasi di emailmu."],
  email_terpakai: [409, "Email ini sudah terdaftar. Coba masuk."],
  kata_sandi_lemah: [400, "Kata sandi terlalu mudah ditebak. Pakai yang lebih panjang."],
  tanda_tangan_salah: [401, "Tanda tangan tidak cocok."],
  tidak_berwenang: [401, "Kode admin tidak cocok."],
  layanan_terganggu: [503, "Penyimpanan sedang terganggu. Coba lagi sebentar lagi."],
} as const satisfies Record<string, readonly [number, string]>;
export type ErrorCode = keyof typeof ERRORS;

/** A refusal the visitor may see. Everything else stays in the server log. */
export class RequestError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode) {
    super(code);
    this.code = code;
  }
}

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new RequestError("tidak_valid");
  return parsed.data;
}

/** Turns a refusal into an answer. Anything unexpected is logged and stays vague outside. */
export async function guard(log: (message: string, error?: unknown) => void, work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.code);
    log("Request failed", error);
    return errorResponse("layanan_terganggu");
  }
}

const PRIVATE = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

export function jsonResponse(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { ...PRIVATE, ...headers } });
}

export function errorResponse(code: ErrorCode): Response {
  const [status, message] = ERRORS[code];
  return jsonResponse({ error: { code, message } }, status);
}

/** Browsers always say where a request comes from, so another site cannot use a visitor's cookie. */
export function isSameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = headers.get("origin");
  return !origin || (URL.canParse(origin) && new URL(origin).host === headers.get("host"));
}

/** Reads a body and stops early when it is too large. */
export async function readText(request: Request, maxBytes: number): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RequestError("terlalu_besar");
    }
    chunks.push(value);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new RequestError("tidak_valid");
  }
}

/** Only JSON from this site itself. */
export async function readJson(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  if (!isSameOrigin(request.headers)) throw new RequestError("asal_ditolak");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new RequestError("bukan_json");
  const text = await readText(request, maxBytes);
  try {
    return JSON.parse(text);
  } catch {
    throw new RequestError("tidak_valid");
  }
}

/** Sends events while the work goes on. When the visitor leaves, `signal` stops the work. */
export function streamEvents(options: {
  visitorGone: AbortSignal;
  headers: HeadersInit;
  work: (send: (event: StreamEvent) => void, signal: AbortSignal) => Promise<void>;
  onError: (error: unknown) => void;
  background: (work: Promise<void>) => void;
}): Response {
  const stop = new AbortController();
  const signal = AbortSignal.any([options.visitorGone, stop.signal]);
  const encoder = new TextEncoder();
  let isOpen = true;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: StreamEvent) => {
        if (!isOpen) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          isOpen = false;
          stop.abort();
        }
      };
      const running = options
        .work(send, signal)
        .catch((error) => {
          options.onError(error);
          send({ type: "error", code: "kesalahan_server" });
        })
        .finally(() => {
          if (isOpen) controller.close();
          isOpen = false;
        });
      options.background(running);
    },
    cancel() {
      isOpen = false;
      stop.abort();
    },
  });
  return new Response(body, {
    headers: { ...PRIVATE, "content-type": "application/x-ndjson; charset=utf-8", "x-accel-buffering": "no", ...options.headers },
  });
}

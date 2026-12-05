import { SignJWT, importPKCS8 } from "jose";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const UPLOAD_URL =
  "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink";

export function isGoogleDriveConfigured(): boolean {
  const hasOAuth = Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN
  );
  const hasServiceAccount = Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_EMAIL &&
      process.env.GOOGLE_DRIVE_PRIVATE_KEY
  );
  return hasOAuth || hasServiceAccount;
}

async function getGoogleAccessToken(): Promise<string> {
  if (
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
    process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
    process.env.GOOGLE_OAUTH_REFRESH_TOKEN
  ) {
    const tokenRes = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID,
        client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
        refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`Google OAuth refresh failed: ${errText}`);
    }

    const tokenJson = (await tokenRes.json()) as { access_token: string };
    return tokenJson.access_token;
  }

  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL;
  const rawPrivateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY;

  if (!clientEmail || !rawPrivateKey) {
    throw new Error("Google Drive credentials are not configured.");
  }

  const pem = rawPrivateKey.replace(/\\n/g, "\n");
  const privateKey = await importPKCS8(pem, "RS256");

  const assertion = await new SignJWT({ scope: DRIVE_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(clientEmail)
    .setSubject(clientEmail)
    .setAudience(TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(privateKey);

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Google OAuth token exchange failed: ${errText}`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token: string };
  return tokenJson.access_token;
}

export async function uploadFileToDrive(options: {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  folderId: string;
}): Promise<{ fileId: string; webViewLink: string | null }> {
  const accessToken = await getGoogleAccessToken();
  const boundary = `shssa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const metadata = JSON.stringify({
    name: options.fileName,
    parents: [options.folderId],
    mimeType: options.mimeType,
  });

  const encoder = new TextEncoder();
  const part1 = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${options.mimeType}\r\n\r\n`
  );
  const part2 = encoder.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(part1.length + options.bytes.length + part2.length);
  body.set(part1, 0);
  body.set(options.bytes, part1.length);
  body.set(part2, part1.length + options.bytes.length);

  const uploadRes = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive upload failed: ${errText}`);
  }

  const json = (await uploadRes.json()) as {
    id: string;
    webViewLink?: string;
  };
  return { fileId: json.id, webViewLink: json.webViewLink ?? null };
}

export async function uploadReceiptPdfToDrive(options: {
  fileName: string;
  pdfBytes: Uint8Array;
}): Promise<{ fileId: string; webViewLink: string | null }> {
  const folderId = process.env.GOOGLE_DRIVE_RECEIPTS_FOLDER_ID;
  if (!folderId) {
    throw new Error("GOOGLE_DRIVE_RECEIPTS_FOLDER_ID is not configured.");
  }
  return uploadFileToDrive({
    fileName: options.fileName,
    mimeType: "application/pdf",
    bytes: options.pdfBytes,
    folderId,
  });
}

export async function uploadEventPhotoToDrive(options: {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}): Promise<{ fileId: string; proxyUrl: string }> {
  const folderId = process.env.GOOGLE_DRIVE_EVENTS_FOLDER_ID;
  if (!folderId) {
    throw new Error("GOOGLE_DRIVE_EVENTS_FOLDER_ID is not configured.");
  }
  const res = await uploadFileToDrive({
    fileName: options.fileName,
    mimeType: options.mimeType,
    bytes: options.bytes,
    folderId,
  });
  return {
    fileId: res.fileId,
    proxyUrl: `/api/public/drive-image/${res.fileId}`,
  };
}

export async function fetchDriveFileBytes(fileId: string): Promise<{
  bytes: Uint8Array;
  contentType: string;
}> {
  const accessToken = await getGoogleAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Drive file: ${res.status}`);
  }
  const contentType = res.headers.get("content-type") || "image/jpeg";
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { bytes, contentType };
}

export async function trashDriveFile(fileId: string): Promise<void> {
  const accessToken = await getGoogleAccessToken();
  await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ trashed: true }),
    }
  );
}

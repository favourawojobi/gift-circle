import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const STORE_NAME = "gift-circle-data";

export function store() {
  return getStore(STORE_NAME);
}

export function randomId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function randomToken(prefix) {
  return `${prefix}_${crypto.randomBytes(18).toString("base64url")}`;
}

export function generateJoinCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `GIFT-${code.slice(0, 3)}${code.slice(3)}`;
}

export function normalizeJoinCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

export async function getCircle(circleId) {
  if (!circleId) return null;
  return await store().get(`circle:${circleId}`, { type: "json" });
}

export async function saveCircle(circle) {
  await store().setJSON(`circle:${circle.id}`, circle);
}

export async function getCircleByCode(joinCode) {
  const normalized = normalizeJoinCode(joinCode);
  if (!normalized) return null;
  const ref = await store().get(`code:${normalized}`, { type: "json" });
  if (!ref?.circleId) return null;
  return await getCircle(ref.circleId);
}

export async function indexJoinCode(joinCode, circleId) {
  const normalized = normalizeJoinCode(joinCode);
  await store().setJSON(`code:${normalized}`, { circleId });
}

export async function indexOrganiserToken(token, circleId) {
  await store().setJSON(`org:${token}`, { circleId });
}

export async function getCircleByOrganiserToken(token) {
  if (!token) return null;
  const ref = await store().get(`org:${token}`, { type: "json" });
  if (!ref?.circleId) return null;
  return await getCircle(ref.circleId);
}

export async function indexMemberToken(token, circleId, memberId) {
  await store().setJSON(`token:${token}`, { circleId, memberId });
}

export async function getMemberContextByToken(token) {
  if (!token) return null;
  const ref = await store().get(`token:${token}`, { type: "json" });
  if (!ref?.circleId || !ref?.memberId) return null;
  const circle = await getCircle(ref.circleId);
  if (!circle) return null;
  const member = circle.members.find((m) => m.id === ref.memberId);
  if (!member) return null;
  return { circle, member };
}

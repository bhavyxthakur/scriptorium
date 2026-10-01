/**
 * ImageKit client used for profile-photo uploads.
 *
 * Created lazily on first use so the server still starts (and every other
 * feature keeps working) when IMAGEKIT_PRIVATE_KEY is not configured.
 */
import ImageKit from "@imagekit/nodejs";
import { HttpError } from "../utils/httpError.js";

let client = null;

export const getImageKit = () => {
  if (!process.env.IMAGEKIT_PRIVATE_KEY) {
    throw new HttpError(503, "Photo uploads are not configured: set IMAGEKIT_PRIVATE_KEY on the server");
  }
  client ??= new ImageKit({ privateKey: process.env.IMAGEKIT_PRIVATE_KEY });
  return client;
};

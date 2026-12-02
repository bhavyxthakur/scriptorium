/**
 * ImageKit client used for profile-photo uploads.
 *
 * Created lazily on first use so the server still starts (and every other
 * feature keeps working) when IMAGEKIT_PRIVATE_KEY is not configured.
 */
import ImageKit from "@imagekit/nodejs";
import { HttpError } from "../utils/httpError.js";
import { configMessage } from "../utils/env.js";

/** Shown to end users in production when photo uploads are misconfigured. */
export const PHOTO_UNAVAILABLE = "Photo uploads are temporarily unavailable. Please try again later.";

let client = null;

export const getImageKit = () => {
  if (!process.env.IMAGEKIT_PRIVATE_KEY) {
    throw new HttpError(
      503,
      configMessage("Photo uploads are not configured: set IMAGEKIT_PRIVATE_KEY on the server", PHOTO_UNAVAILABLE),
    );
  }
  client ??= new ImageKit({ privateKey: process.env.IMAGEKIT_PRIVATE_KEY });
  return client;
};

/**
 * Authentication left-panel media configuration.
 * Replace `VITE_AUTH_VIDEO_URL` in `client/.env` or place a video at `client/public/auth-bg.mp4`.
 */
export const AUTH_VIDEO_SRC =
  import.meta.env.VITE_AUTH_VIDEO_URL || "/auth-bg.mp4";

export const AUTH_FALLBACK_IMAGE_SRC =
  import.meta.env.VITE_AUTH_FALLBACK_IMAGE_URL || "/auth-fallback.svg";

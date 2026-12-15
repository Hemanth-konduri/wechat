import { ReactNode, useState } from "react";
import {
  AUTH_FALLBACK_IMAGE_SRC,
  AUTH_VIDEO_SRC,
} from "../../config/authMedia";

interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  return (
    <div className="flex min-h-dvh w-full flex-col bg-white text-neutral-900 lg:flex-row">
      <div className="hidden lg:block lg:w-[53%] lg:p-4 xl:p-5">
        <div className="relative h-[calc(100dvh-2rem)] w-full overflow-hidden rounded-[28px] bg-[#eaeae8] xl:h-[calc(100dvh-2.5rem)]">
          <img
            src={AUTH_FALLBACK_IMAGE_SRC}
            alt="Minimal 3D visual backdrop"
            className="h-full w-full object-cover"
          />

          {!videoFailed && (
            <video
              src={AUTH_VIDEO_SRC}
              poster={AUTH_FALLBACK_IMAGE_SRC}
              autoPlay
              loop
              muted
              playsInline
              controls={false}
              disablePictureInPicture
              onCanPlay={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 motion-reduce:transition-none ${
                videoReady ? "opacity-100" : "opacity-0"
              }`}
            />
          )}
        </div>
      </div>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-[360px]">{children}</div>
      </main>
    </div>
  );
}

import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { Photo } from "@/components/ui/photo";
import { loadHomeData } from "@/features/home/content";
import { defaultPhotos } from "@/features/home/photos";

/** Frame of the sign-in pages: the form, beside a photograph on a wide screen. Without `title`, the content brings its own. */
export async function AuthShell({ title, children }: { title?: string; children: ReactNode }) {
  const t = await getTranslations("Auth");
  return (
    <main className="grid flex-1 lg:-mt-(--header-h) lg:min-h-svh lg:grid-cols-2">
      <div className="relative hidden lg:block">
        <Suspense fallback={null}>
          <LoginPhoto />
        </Suspense>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,#090909,transparent_60%),linear-gradient(to_bottom,rgb(9_9_9/0.7),transparent_25%)]" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-4 ps-(--gutter) pe-12 pb-16">
          <p className="display text-title">{t("welcomeTitle")}</p>
          <p className="max-w-md text-neutral-700">{t("welcomeText")}</p>
        </div>
      </div>
      <div className="flex flex-col justify-center px-(--gutter) py-12 lg:py-28">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-7">
          {title ? <h1 className="page-title">{title}</h1> : null}
          {children}
        </div>
      </div>
    </main>
  );
}

async function LoginPhoto() {
  const { photos } = await loadHomeData();
  return <Photo src={photos.login ?? defaultPhotos.login} alt="" sizes="50vw" className="absolute! inset-0" />;
}

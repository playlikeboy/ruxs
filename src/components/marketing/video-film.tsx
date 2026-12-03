// Native, static video player for marketing pages. No client JS: the browser's
// own controls, a poster frame, and captions. preload="none" keeps the page
// light until someone presses play.

export type FilmSource = {
  /** Base path under /public without extension, e.g. "/videos/ruxs-launch". */
  src: string;
  title: string;
  captionsLabel: string;
  captionsLang: string;
};

export function VideoFilm({ film, className = "" }: { film: FilmSource; className?: string }) {
  return (
    <video
      controls
      playsInline
      preload="none"
      poster={`${film.src}.jpg`}
      aria-label={film.title}
      width={1920}
      height={1080}
      className={`block aspect-video w-full rounded-card bg-ink object-cover ${className}`}
    >
      <source src={`${film.src}.mp4`} type="video/mp4" />
      <track kind="captions" src={`${film.src}.vtt`} srcLang={film.captionsLang} label={film.captionsLabel} />
      Your browser can&apos;t play this video. <a href={`${film.src}.mp4`}>Download it</a>.
    </video>
  );
}

export const launchFilm: FilmSource = {
  src: "/videos/ruxs-launch",
  title: "RUXs launch film",
  captionsLabel: "English",
  captionsLang: "en",
};

export const merchantGuide: FilmSource = {
  src: "/videos/ruxs-merchant-onboarding",
  title: "Merchant onboarding guide (Hindi)",
  captionsLabel: "हिन्दी",
  captionsLang: "hi",
};

export const parentsGuide: FilmSource = {
  src: "/videos/ruxs-parents-guide",
  title: "How to use the RUXs app, for parents (Hindi)",
  captionsLabel: "हिन्दी",
  captionsLang: "hi",
};

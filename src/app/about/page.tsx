import type { Metadata } from "next";

export const metadata: Metadata = { title: "About and credits" };

export default function AboutPage() {
  return (
    <article className="prose" style={{ paddingTop: "1.5rem" }}>
      <h1>About Hifz Quraan</h1>
      <p>
        Hifz Quraan is a Quran reader for reading, listening and memorising. You can read by surah, juz or page,
        choose translations, see word by word meanings, read tafsir, and listen to many reciters with verse repeat
        for memorisation.
      </p>
      <h2>Credits</h2>
      <ul>
        <li>
          Quran text, translations, word by word data, tafsir, chapter information and recitation audio come from the{" "}
          <a href="https://quran.foundation" rel="noopener noreferrer" target="_blank">Quran Foundation</a> API. Each
          translation and tafsir is credited to its author where it is shown.
        </li>
        <li>Recitations are by the reciters named in the settings and the audio player.</li>
        <li>
          Arabic fonts: Amiri Quran and Scheherazade New, both under the SIL Open Font License.
        </li>
      </ul>
      <h2>Your data</h2>
      <p>
        There are no accounts yet. Settings, bookmarks and your reading place are stored in this browser only and are
        never sent to a server.
      </p>
    </article>
  );
}

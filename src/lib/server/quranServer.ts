import "server-only";
import type { QuranFetcher } from "../quran/api";
import { toSearchParams } from "../quran/api";
import { upstream } from "./upstream";

/** Server components fetch straight from the upstream API (no proxy hop). */
export const serverFetcher: QuranFetcher = (path, params) => upstream().get(path, toSearchParams(params));

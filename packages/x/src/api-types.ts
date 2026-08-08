/** Minimal shapes for the v2 endpoints this package touches. */

export interface RawPublicMetrics {
  like_count?: number;
  reply_count?: number;
  retweet_count?: number;
  quote_count?: number;
  impression_count?: number;
  bookmark_count?: number;
}

export interface RawTweet {
  id: string;
  text: string;
  created_at?: string;
  author_id?: string;
  public_metrics?: RawPublicMetrics;
}

export interface RawUser {
  id: string;
  username: string;
  name: string;
}

export interface RawIncludes {
  users?: RawUser[];
}

export interface TweetLookupResponse {
  data?: RawTweet;
  includes?: RawIncludes;
  errors?: Array<{ detail?: string; title?: string }>;
}

export interface TweetSearchResponse {
  data?: RawTweet[];
  includes?: RawIncludes;
  meta?: { result_count?: number };
}

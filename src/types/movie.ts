export interface IMovie {
  _id: string;
  title: string;
  releaseYear: number;
  genres: string[];
  director: string;
  actors: string[];
  description: string;
}

// What a client may send: everything except _id, which the server creates.
export type MovieFields = Omit<IMovie, '_id'>;

// Vite serves these imports as static file URLs.
declare module "*?url" {
  const url: string;
  export default url;
}

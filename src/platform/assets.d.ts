/** Metro turns an imported font into the number of an asset in the app. */
declare module "*.ttf" {
  const asset: number;
  export default asset;
}

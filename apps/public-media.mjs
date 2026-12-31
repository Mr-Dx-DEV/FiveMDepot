// This list gates both Worker routing and the upload directory. Keep the full
// historical manifest offline for provenance and recovery.
export const sharedFonts=['dm.woff2','dm-license.txt'];
export const publicMedia={
  agency:[...sharedFonts,'agency.webp'],docs:sharedFonts,support:sharedFonts,
  store:[...sharedFonts,'drive.woff2','drive-license.txt']
};

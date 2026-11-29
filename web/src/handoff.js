// Passes an image from the Cek Gambar page to the Editor without uploading it again.
let pending = null;
export const giveHandoff = (file) => { pending = file || null; };
export const takeHandoff = () => { const f = pending; pending = null; return f; };

// A ready-made sample image for the Cek Gambar demo button on the home page.
let sample = null;
export const giveCheckSample = (file) => { sample = file || null; };
export const takeCheckSample = () => { const f = sample; sample = null; return f; };

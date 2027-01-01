// Derive the label from the exact reviewed file. A familiar project ID alone
// says nothing about who supplied a new release or whether it is an example.
const indexes = new WeakMap();
const key = (kind, id, version) => kind + '/' + id + '/' + version;

export function releaseFile(ctx, kind, id, version) {
  const files = ctx.publishedFiles;
  if (!files) return;
  let index = indexes.get(files);
  if (!index) {
    index = new Map(files.map(file => [key(file.kind, file.id, file.version), file]));
    indexes.set(files, index);
  }
  return index.get(key(kind, id, version));
}

export function isStarter(file) {
  return file?.repository === 'SWG-Source/mods' && file.path.startsWith('starters/');
}

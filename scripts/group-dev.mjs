let localDatabase;
export function initGroupDevDatabase() {
  if (!localDatabase) {
    localDatabase = Promise.all([
      import('@electric-sql/pglite'), import('../server/group-db.js'),
    ]).then(async ([{ PGlite }, { initializeGroupDatabase }]) => {
      const database = await PGlite.create('.mealcare-group.local');
      return initializeGroupDatabase(database);
    });
  }
}
export function groupDevDatabase() {
  return localDatabase;
}

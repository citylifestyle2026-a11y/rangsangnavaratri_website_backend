// Add further numbered photos here as your collection grows.
export const galleryImages = [1, 2, 3, 4, 5].map((number) => ({
  id: number,
  title: ['Grand Garba', 'Raasa Nights', 'Dandiya Beats', 'Festival Lights', 'Navratri Spirit'][number - 1],
  // The photos intentionally stay in the requested numeric source convention.
  src: `/src/assets/images/${number}.jpg`,
}));

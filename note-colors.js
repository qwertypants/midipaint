// Chromatic order from C. Octaves share the same color.
const noteColors = [
  '#ff5353', '#ff8045', '#ffb347', '#ffe061',
  '#b5eb59', '#57e581', '#45e2ba', '#48d7fc',
  '#669cff', '#9d85ff', '#d97cff', '#ff72b5',
];

const noteColorUniform = noteColors.flatMap(color =>
  [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16) / 255)
);

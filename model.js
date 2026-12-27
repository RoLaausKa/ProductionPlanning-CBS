/* Master data and scenarios. Change numbers here to adapt the exercise.
   All times are in working minutes. One shift = 480 min (06:00-14:00), five days. */
const MODEL = {
  shift: 480, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startHour: 6,

  stations: [
    { id: 'SAW',   name: 'Sawing',    note: 'Cuts bar stock' },
    { id: 'LATHE', name: 'Turning',   note: 'CNC lathe' },
    { id: 'MILL',  name: 'Milling',   note: 'Machining centre' },
    { id: 'ASSY',  name: 'Assembly',  note: 'Workbench' },
    { id: 'TEST',  name: 'Test & pack', note: 'Then goods issue' },
  ],

  /* per: pieces per finished unit. route: [station, setup min, run min per piece] */
  products: {
    'GR-100': { name: 'Guide roller, standard', price: 60, items: {
      shaft:    { name: 'Shaft',    per: 1, route: [['SAW', 10, 1],   ['LATHE', 20, 3], ['MILL', 15, 2]] },
      roller:   { name: 'Roller',   per: 1, route: [['SAW', 10, 1],   ['LATHE', 20, 4]] },
      bracket:  { name: 'Bracket',  per: 2, route: [['SAW', 10, 0.5], ['MILL', 25, 2.5]] },
      assembly: { name: 'Assembly', per: 1, route: [['ASSY', 10, 6],  ['TEST', 5, 3]] },
    } },
    'GR-200': { name: 'Guide roller, heavy duty', price: 85, items: {
      shaft:    { name: 'Shaft',    per: 1, route: [['SAW', 10, 1.5], ['LATHE', 25, 4], ['MILL', 20, 3]] },
      roller:   { name: 'Roller',   per: 1, route: [['SAW', 10, 1.5], ['LATHE', 25, 5]] },
      bracket:  { name: 'Bracket',  per: 2, route: [['SAW', 10, 1],   ['MILL', 30, 3]] },
      assembly: { name: 'Assembly', per: 1, route: [['ASSY', 15, 8],  ['TEST', 5, 4]] },
    } },
  },
  bought: ['2 bearings', '4 screws'],

  cost: {
    wipPerHour: 3,        // per released, unfinished work order
    latePerHour: 30,      // per started hour after the due date
    notDelivered: 400,    // per accepted order not shipped at the end
    extraPerHour: 45,     // extra operator, per station
    extraSpeed: 1.5,
  },
};

/* orders: [number, product, quantity, arrives at, due at] with times as [day, hour] */
const ROUNDS = {
  training: {
    name: 'Training shift', days: 2, blurb: 'Two days, three orders, no disruptions. Learn the controls.',
    orders: [
      [101, 'GR-100', 10, [1, 6], [1, 14]],
      [102, 'GR-200', 8,  [1, 6], [2, 11]],
      [103, 'GR-100', 12, [1, 10], [2, 14]],
    ],
    events: [],
  },
  calm: {
    name: 'Week 1: calm', days: 5, blurb: 'Five days, ten orders, no disruptions.',
    orders: null, events: [],
  },
  storm: {
    name: 'Week 2: disruptions', days: 5, blurb: 'The same ten orders, but not everything goes to plan.',
    orders: null,
    events: [
      { at: [1, 12.5], type: 'breakdown', station: 'LATHE', title: 'Lathe breakdown',
        text: 'The spindle drive of the CNC lathe has failed. Turning stops until it is repaired.',
        options: [
          { label: 'Normal repair', detail: '4 hours, no extra cost', minutes: 240, cost: 0 },
          { label: 'Express service', detail: '1.5 hours, €250', minutes: 90, cost: 250 } ] },
      { at: [2, 8], type: 'material', product: 'GR-200', title: 'Bearings are late',
        text: 'The supplier cannot deliver the bearings for GR-200. No GR-200 assembly can start until they arrive. Parts production is not affected.',
        options: [
          { label: 'Wait for the supplier', detail: 'Arrives in 10 working hours, no extra cost', minutes: 600, cost: 0 },
          { label: 'Order by courier', detail: 'Arrives in 3 hours, €200', minutes: 180, cost: 200 } ] },
      { at: [3, 9], type: 'rush', order: [111, 'GR-100', 8, [3, 9], [4, 12]], factor: 2, title: 'Rush order',
        text: 'A key customer needs 8 × GR-100 by Thu 12:00 and pays twice the normal price. If you accept and fail, the normal penalties apply.',
        options: [
          { label: 'Accept the order', detail: '€960 revenue if shipped', accept: true, cost: 0 },
          { label: 'Decline', detail: 'No revenue, no risk', accept: false, cost: 0 } ] },
      { at: [4, 6], type: 'slow', station: 'MILL', speed: 0.6, title: 'Milling operator is ill',
        text: 'A trainee runs the machining centre today. Milling works at 60% speed until the end of the shift.',
        options: [
          { label: 'Continue with the trainee', detail: '60% speed for 8 hours', minutes: 480, cost: 0 },
          { label: 'Hire a temporary operator', detail: 'Full speed after 1 hour, €220', minutes: 60, cost: 220 } ] },
    ],
    /* Scrap is found when this work order finishes its last operation. */
    scrap: { order: 104, item: 'bracket', qty: 5 },
  },
};
ROUNDS.calm.orders = ROUNDS.storm.orders = [
  [101, 'GR-100', 20, [1, 6],  [2, 10]],
  [102, 'GR-200', 12, [1, 6],  [2, 14]],
  [103, 'GR-100', 16, [1, 6],  [3, 10]],
  [104, 'GR-200', 20, [1, 6],  [3, 14]],
  [105, 'GR-100', 24, [1, 10], [4, 10]],
  [106, 'GR-100', 10, [2, 6],  [3, 12]],
  [107, 'GR-200', 16, [2, 8],  [4, 14]],
  [108, 'GR-100', 20, [2, 12], [5, 10]],
  [109, 'GR-200', 14, [3, 6],  [5, 14]],
  [110, 'GR-100', 18, [3, 8],  [5, 14]],
];
if (typeof module !== 'undefined') module.exports = { MODEL, ROUNDS };

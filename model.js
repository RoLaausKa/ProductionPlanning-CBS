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
    name: 'Training shift', days: 2, blurb: 'Two days, three orders, no disruptions.',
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
    name: 'Week 2: disruptions', days: 5, blurb: 'The same ten orders and three disruptions. They are the same for every group.',
    orders: null,
    /* Same time, same kind, same length for every group. Students see only the estimate
       in `detail` and `range` (minutes); `minutes` is what really happens. */
    events: [
      { at: [1, 12.5], type: 'breakdown', station: 'LATHE', title: 'Lathe breakdown',
        text: 'The spindle drive of the CNC lathe has failed. Turning stops until it is repaired. Nobody can say exactly how long that takes.',
        options: [
          { label: 'Normal repair', detail: 'Probably 2 to 5 hours, no extra cost', range: [120, 300], minutes: 210, cost: 0 },
          { label: 'Express service', detail: 'Probably 1 to 2 hours, €250', range: [60, 120], minutes: 90, cost: 250 } ] },
      { at: [2, 8], type: 'material', product: 'GR-200', title: 'Bearings are late',
        text: 'The supplier cannot deliver the bearings for GR-200 on time. No GR-200 assembly can start until they arrive. Parts production is not affected.',
        options: [
          { label: 'Wait for the supplier', detail: 'Probably 6 to 12 working hours, no extra cost', range: [360, 720], minutes: 600, cost: 0 },
          { label: 'Order by courier', detail: 'Probably 2 to 4 hours, €200', range: [120, 240], minutes: 180, cost: 200 } ] },
      { at: [4, 6], type: 'slow', station: 'MILL', speed: 0.7, title: 'Milling operator is ill',
        text: 'A trainee runs the machining centre today. Milling will be slower than in the routing until the end of the shift.',
        options: [
          { label: 'Continue with the trainee', detail: 'Probably 60 to 80% speed for 8 hours, no extra cost', minutes: 480, cost: 0 },
          { label: 'Hire a temporary operator', detail: 'Full speed after 1 hour, €220', minutes: 60, cost: 220 } ] },
    ],
    /* Optional scrap, found when this work order finishes its last operation, so the time
       depends on the group. To use it: scrap: { order: 104, item: 'bracket', qty: 5 } */
    scrap: null,
  },
  fresh: {
    name: 'Week 3: new orders', days: 5, blurb: 'New orders and new disruptions. Use what you have learned.',
    orders: [
      [201, 'GR-200', 14, [1, 6],  [2, 10]],
      [202, 'GR-100', 22, [1, 6],  [2, 14]],
      [203, 'GR-100', 12, [1, 6],  [3, 10]],
      [204, 'GR-200', 18, [1, 8],  [3, 14]],
      [205, 'GR-100', 26, [1, 12], [4, 10]],
      [206, 'GR-200', 10, [2, 6],  [4, 12]],
      [207, 'GR-100', 18, [2, 10], [4, 14]],
      [208, 'GR-200', 16, [2, 12], [5, 10]],
      [209, 'GR-100', 20, [3, 6],  [5, 14]],
    ],
    events: [
      { at: [1, 11], type: 'material', product: 'GR-100', title: 'Bearings are late',
        text: 'The bearings for GR-100 are held at customs. No GR-100 assembly can start until they arrive. Parts production is not affected.',
        options: [
          { label: 'Wait for customs', detail: 'Probably 4 to 10 working hours, no extra cost', range: [240, 600], minutes: 420, cost: 0 },
          { label: 'Buy from a local dealer', detail: 'Probably 1 to 3 hours, €200', range: [60, 180], minutes: 120, cost: 200 } ] },
      { at: [2, 10], type: 'breakdown', station: 'MILL', title: 'Milling machine stops',
        text: 'The tool changer of the machining centre is jammed. Milling stops until it is repaired. Nobody can say exactly how long that takes.',
        options: [
          { label: 'Repair it with your own team', detail: 'Probably 1 to 4 hours, no extra cost', range: [60, 240], minutes: 180, cost: 0 },
          { label: 'Call the manufacturer', detail: 'Probably 1 to 2 hours, €250', range: [60, 120], minutes: 75, cost: 250 } ] },
      { at: [3, 9], type: 'rush', order: [210, 'GR-200', 6, [3, 9], [4, 14]], factor: 2, title: 'Rush order',
        text: 'A key customer needs 6 × GR-200 by Thu 14:00 and pays twice the normal price. If you accept and ship late, the normal penalties apply.',
        options: [
          { label: 'Accept the order', detail: '€1,020 revenue if shipped', accept: true, cost: 0 },
          { label: 'Decline', detail: 'No revenue, no risk', accept: false, cost: 0 } ] },
    ],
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

/* The challenge runs on a shared clock. All values in real minutes. */
const CHALLENGE = { rounds: ['calm', 'storm', 'fresh'], plan: 4, run: 12, recap: 4, weekIn: 10, maxGroups: 6 };
if (typeof module !== 'undefined') module.exports = { MODEL, ROUNDS, CHALLENGE };

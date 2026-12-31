// Screw heads that both the library box and a counterbore need. The sources are named in std2.js and in tools/sizes/parts.json.
// head Ø, head height, then what the drive needs
export const BUTTON = { M3: [5.7, 1.65, 2, 1.04], M4: [7.6, 2.2, 2.5, 1.3], M5: [9.5, 2.75, 3, 1.56], M6: [10.5, 3.3, 4, 2.08], M8: [14, 4.4, 5, 2.6], M10: [17.5, 5.5, 6, 3.12], M12: [21, 6.6, 8, 4.16], M16: [28, 8.8, 10, 5.2] };
export const LOW = { M3: [5.5, 2, 2, 1.5], M4: [7, 2.8, 2.5, 2.3], M5: [8.5, 3.5, 3, 2.7], M6: [10, 4, 4, 3], M8: [13, 5, 5, 3.8], M10: [16, 6, 7, 4.5], M12: [18, 7, 8, 5], M14: [21, 8, 10, 5.3], M16: [24, 9, 12, 5.5], M20: [30, 11, 14, 7.5], M24: [36, 13, 17, 8] };
export const PAN = { M2: [4, 1.6, 6, 1.75, 0.63, 3.2], 'M2.5': [5, 2.1, 8, 2.4, 0.91, 4], M3: [5.6, 2.4, 10, 2.8, 1.01, 5], M4: [8, 3.1, 20, 3.95, 1.27, 6.5], M5: [9.5, 3.7, 25, 4.5, 1.52, 8], M6: [12, 4.6, 30, 5.6, 2.02, 10], M8: [16, 6, 45, 7.95, 2.79, 13], M10: [20, 7.5, 50, 8.95, 3.62, 16] };
// heads a counterbore can be made for, beside the usual socket head: [name, table]
export const HEADS = { low: ['Low socket head', LOW], button: ['Button head', BUTTON], pan: ['Pan head', PAN] };

const fs = require('fs');
const path = require('path');

const tw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'twist_boards.json'), 'utf8'));

const dataJs = `// LumaLink 2.0 Data Bundle (auto-synced with data/twist_boards.json via scripts/sync_data.js)
window.LUMA_DATA = {
  // Set false before Play Store launch to lock chapters sequentially behind progress
  UNLOCK_ALL_FOR_TESTING: true,

  THEMES: {
    ceramic: {
      id: 'ceramic', name: 'Botanical Cream', desc: 'Warm porcelain & jewel glass', cost: 0,
      vars: {
        '--bg': '#F3ECE0',
        '--bg-grad': 'radial-gradient(circle at 20% 0%, #FFF9EE 0%, #F1E8D8 55%, #E7DCC8 100%)',
        '--surface': '#FFFDF8', '--surface-2': '#EAE1D1', '--cell': '#E8DEC9', '--cell-border': '#D5C8B0',
        '--ink': '#241F1A', '--ink-muted': '#6C6053', '--accent': '#C95332', '--accent-2': '#E48C2E',
        '--accent-soft': 'rgba(201, 83, 50, 0.13)', '--success': '#247855', '--success-soft': 'rgba(36, 120, 85, 0.13)'
      },
      canvasBg: '#EFE7D6', pattern: 'grain', cellTop: '#E9DFCA', cellShadow: '#CBBFA7', cellDot: 'rgba(36,31,26,0.11)',
      pipes: ['#D15032', '#268769', '#3069A8', '#D6941E', '#8549A3', '#C44572', '#527E2B', '#16859E', '#7A5230', '#5856A8']
    },
    midnight: {
      id: 'midnight', name: 'Midnight Synth', desc: 'Deep slate with 3D neon tubes', cost: 6,
      vars: {
        '--bg': '#0C1220',
        '--bg-grad': 'radial-gradient(circle at 20% 0%, #1C2947 0%, #101829 55%, #090E18 100%)',
        '--surface': '#172236', '--surface-2': '#21304C', '--cell': '#1E2C47', '--cell-border': '#2E4166',
        '--ink': '#F2F6FF', '--ink-muted': '#96A6C8', '--accent': '#38BDF8', '--accent-2': '#6366F1',
        '--accent-soft': 'rgba(56, 189, 248, 0.16)', '--success': '#34D399', '--success-soft': 'rgba(52, 211, 153, 0.16)'
      },
      canvasBg: '#101828', pattern: 'bokeh', cellTop: '#1D2940', cellShadow: '#090F1A', cellDot: 'rgba(242,246,255,0.10)',
      pipes: ['#FF5D73', '#2DD4BF', '#60A5FA', '#FBBF24', '#C084FC', '#FB923C', '#A3E635', '#F472B6', '#38BDF8', '#E2E8F0']
    },
    chai: {
      id: 'chai', name: 'Chai & Clay', desc: 'Spiced sandstone & terracotta', cost: 15,
      vars: {
        '--bg': '#ECE1D0',
        '--bg-grad': 'radial-gradient(circle at 20% 0%, #FAF2E6 0%, #E9DAC4 55%, #DCC9AE 100%)',
        '--surface': '#FAF3E8', '--surface-2': '#DFCEB5', '--cell': '#DDCCB2', '--cell-border': '#C8B496',
        '--ink': '#362417', '--ink-muted': '#765B45', '--accent': '#B35316', '--accent-2': '#D48A25',
        '--accent-soft': 'rgba(179, 83, 16, 0.13)', '--success': '#437449', '--success-soft': 'rgba(67, 116, 73, 0.13)'
      },
      canvasBg: '#E6D7C0', pattern: 'linen', cellTop: '#DBC9AD', cellShadow: '#B9A383', cellDot: 'rgba(54,36,23,0.11)',
      pipes: ['#B84422', '#47784E', '#C98516', '#5E467A', '#267787', '#A14358', '#6B6628', '#2E5B94', '#8F4F24', '#4A4E59']
    },
    emerald: {
      id: 'emerald', name: 'Jade Atrium', desc: 'Botanical glass & brass accents', cost: 27,
      vars: {
        '--bg': '#E6F0EA',
        '--bg-grad': 'radial-gradient(circle at 20% 0%, #F5FBF7 0%, #E2EFE7 55%, #D3E4DA 100%)',
        '--surface': '#F9FDFA', '--surface-2': '#D5E5DC', '--cell': '#D6E6DD', '--cell-border': '#B8CEC2',
        '--ink': '#162920', '--ink-muted': '#4F6E60', '--accent': '#1D7B5A', '--accent-2': '#3EA37E',
        '--accent-soft': 'rgba(29, 123, 90, 0.13)', '--success': '#1D7B5A', '--success-soft': 'rgba(29, 123, 90, 0.15)'
      },
      canvasBg: '#DAE9E0', pattern: 'glass', cellTop: '#CEE0D5', cellShadow: '#A9C1B3', cellDot: 'rgba(22,41,32,0.11)',
      pipes: ['#D46A38', '#1D7B5A', '#346BA8', '#CC961C', '#7C50A2', '#BD466C', '#4E7D2C', '#1D8291', '#8A5229', '#4A5568']
    }
  },

  SYMBOLS: ['●', '▲', '■', '◆', '★', '✦', '✚', '⬟', '◈', '✖'],

  PIPE_STYLES: [
    { id: 'glass', name: 'Liquid Glass', desc: 'Glossy 3D translucent conduits', cost: 0 },
    { id: 'neon', name: 'Neon Tube', desc: 'Glowing bright core filaments', cost: 9 },
    { id: 'ribbon', name: 'Silk Ribbon', desc: 'Matte woven band with stitch line', cost: 18 },
    { id: 'beads', name: 'Ceramic Beads', desc: 'Rounded tactile bead links', cost: 30 }
  ],

  SOUND_PACKS: [
    { id: 'kalimba', name: 'Kalimba', desc: 'Warm plucked thumb piano', cost: 0 },
    { id: 'synth', name: 'Glass Synth', desc: 'Crisp melodic synth tones', cost: 12 },
    { id: 'wood', name: 'Woodblock', desc: 'Percussive marimba clicks', cost: 24 }
  ],

  CHAPTERS: [
    { id: 1, title: 'Warmup', sub: '5×5 pure flow', start: 1, end: 15, tag: 'FLOW' },
    { id: 2, title: 'First Twist', sub: '3D Wall blockers', start: 16, end: 30, tag: 'WALLS' },
    { id: 3, title: 'Overpass', sub: 'Bridge crossovers', start: 31, end: 50, tag: 'BRIDGES' },
    { id: 4, title: 'Precision', sub: 'Exact length clues', start: 51, end: 75, tag: 'MATH' },
    { id: 5, title: 'Master Grid', sub: '8×8 & 9×9 Hybrid Bosses', start: 76, end: 100, tag: 'EXPERT' }
  ],

  ARCHIVE_SPECS: [
    { id: 'arc-1', title: 'Morning Dew', size: 5, pairs: 4, difficulty: 'Easy', seed: 20261 },
    { id: 'arc-2', title: 'Amber Bend', size: 5, pairs: 5, difficulty: 'Easy', seed: 20262 },
    { id: 'arc-3', title: 'Terracotta', size: 6, pairs: 5, difficulty: 'Medium', seed: 20263 },
    { id: 'arc-4', title: 'Sage Circuit', size: 6, pairs: 6, difficulty: 'Medium', seed: 20264 },
    { id: 'arc-5', title: 'Indigo Loom', size: 6, pairs: 6, difficulty: 'Medium', seed: 20265 },
    { id: 'arc-6', title: 'Bazaar Grid', size: 7, pairs: 6, difficulty: 'Hard', seed: 20266 },
    { id: 'arc-7', title: 'Prism Crown', size: 7, pairs: 7, difficulty: 'Hard', seed: 20267 }
  ],

  QUEST_POOL: [
    { id: 'solve_2_no_hint', label: 'Solve 2 boards with 0 hints', target: 2, rewardType: 'hints', rewardAmt: 1, metric: 'winsNoHint' },
    { id: 'solve_daily', label: "Complete today's Daily", target: 1, rewardType: 'stars', rewardAmt: 2, metric: 'dailies' },
    { id: 'solve_twist', label: 'Beat any Twist Board', target: 1, rewardType: 'hints', rewardAmt: 1, metric: 'twists' },
    { id: 'solve_big', label: 'Clear a 6×6+ board under par', target: 1, rewardType: 'stars', rewardAmt: 2, metric: 'bigParWins' },
    { id: 'clean_win', label: 'Win 1 board with 0 undos', target: 1, rewardType: 'hints', rewardAmt: 1, metric: 'noUndoWins' },
    { id: 'solve_3_any', label: 'Complete 3 puzzles today', target: 3, rewardType: 'freeze', rewardAmt: 1, metric: 'wins' }
  ],

  TWIST_BOARDS: ${JSON.stringify(tw)}
};
`;

fs.writeFileSync(path.join(__dirname, '..', 'www', 'js', 'data.js'), dataJs, 'utf8');
console.log('Synced www/js/data.js with', tw.length, 'Twist Boards.');

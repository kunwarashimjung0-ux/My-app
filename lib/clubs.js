'use strict';
/**
 * Club identity: brand colours, short codes, crest-with-fallback.
 *
 * IMPORTANT: real crests are trademarked, so they are NEVER bundled or fetched.
 * Each club is represented by a colour pair + 3-letter code, drawn as a neon
 * monogram by default. The app can overlay a crest image the USER supplies.
 */

const CLUBS = {
  'Arsenal':                       { code: 'ARS', c1: '#EF0107', c2: '#FFFFFF' },
  'Aston Villa':                   { code: 'AVL', c1: '#670E36', c2: '#95BFE5' },
  'AFC Bournemouth':               { code: 'BOU', c1: '#DA291C', c2: '#000000' },
  'Brentford':                     { code: 'BRE', c1: '#E30613', c2: '#FFFFFF' },
  'Brighton & Hove Albion':        { code: 'BHA', c1: '#0057B8', c2: '#FFCD00' },
  'Burnley':                       { code: 'BUR', c1: '#6C1D45', c2: '#99D6EA' },
  'Cardiff City':                  { code: 'CAR', c1: '#0070B5', c2: '#D8B13A' },
  'Charlton Athletic':             { code: 'CHA', c1: '#D4021D', c2: '#FFFFFF' },
  'Chelsea':                       { code: 'CHE', c1: '#034694', c2: '#DBA111' },
  'Coventry City':                 { code: 'COV', c1: '#59B7E3', c2: '#FFFFFF' },
  'Crystal Palace':                { code: 'CRY', c1: '#1B458F', c2: '#C4122E' },
  'Derby County':                  { code: 'DER', c1: '#FFFFFF', c2: '#000000' },
  'Everton':                       { code: 'EVE', c1: '#003399', c2: '#FFFFFF' },
  'Fulham':                        { code: 'FUL', c1: '#FFFFFF', c2: '#000000' },
  'Huddersfield Town':             { code: 'HUD', c1: '#0072CE', c2: '#FFFFFF' },
  'Hull City':                     { code: 'HUL', c1: '#F5A12D', c2: '#000000' },
  'Ipswich Town':                  { code: 'IPS', c1: '#3A64A3', c2: '#FFFFFF' },
  'Leeds United':                  { code: 'LEE', c1: '#1D428A', c2: '#FFCD00' },
  'Leicester City':                { code: 'LEI', c1: '#003090', c2: '#FDBE11' },
  'Liverpool':                     { code: 'LIV', c1: '#C8102E', c2: '#00B2A9' },
  'Luton Town':                    { code: 'LUT', c1: '#F78F1E', c2: '#FFFFFF' },
  'Manchester City':               { code: 'MCI', c1: '#6CABDD', c2: '#1C2C5B' },
  'Manchester United':             { code: 'MUN', c1: '#DA291C', c2: '#FBE122' },
  'Middlesbrough':                 { code: 'MID', c1: '#E21B22', c2: '#FFFFFF' },
  'Newcastle United':              { code: 'NEW', c1: '#241F20', c2: '#FFFFFF' },
  'Norwich City':                  { code: 'NOR', c1: '#FFF200', c2: '#00A650' },
  'Nottingham Forest':             { code: 'NFO', c1: '#DD0000', c2: '#FFFFFF' },
  'Oldham Athletic':               { code: 'OLD', c1: '#0053A0', c2: '#FFFFFF' },
  'Portsmouth':                    { code: 'POR', c1: '#001489', c2: '#FFFFFF' },
  'Queens Park Rangers':           { code: 'QPR', c1: '#1D5BA4', c2: '#FFFFFF' },
  'Reading':                       { code: 'REA', c1: '#004494', c2: '#FFFFFF' },
  'Sheffield United':              { code: 'SHU', c1: '#EE2737', c2: '#000000' },
  'Sheffield Wednesday':           { code: 'SHW', c1: '#0066B3', c2: '#FFFFFF' },
  'Southampton':                   { code: 'SOU', c1: '#D71920', c2: '#FFFFFF' },
  'Stoke City':                    { code: 'STK', c1: '#E03A3E', c2: '#FFFFFF' },
  'Sunderland':                    { code: 'SUN', c1: '#EB172B', c2: '#FFFFFF' },
  'Swansea City':                  { code: 'SWA', c1: '#FFFFFF', c2: '#000000' },
  'Swindon Town':                  { code: 'SWI', c1: '#E30613', c2: '#FFFFFF' },
  'Tottenham Hotspur':             { code: 'TOT', c1: '#132257', c2: '#FFFFFF' },
  'Watford':                       { code: 'WAT', c1: '#FBEE23', c2: '#ED1C24' },
  'West Bromwich Albion':          { code: 'WBA', c1: '#122F67', c2: '#FFFFFF' },
  'West Ham United':               { code: 'WHU', c1: '#7A263A', c2: '#1BB1E7' },
  'Wigan Athletic':                { code: 'WIG', c1: '#003399', c2: '#FFFFFF' },
  'Wolverhampton Wanderers':       { code: 'WOL', c1: '#FDB913', c2: '#231F20' },
  'Wycombe Wanderers':             { code: 'WYC', c1: '#0B3D91', c2: '#FFFFFF' },
  'Yeovil Town':                   { code: 'YEO', c1: '#007A33', c2: '#FFFFFF' },
  'Barnsley':                      { code: 'BAR', c1: '#E30613', c2: '#FFFFFF' },
  'Birmingham City':               { code: 'BIR', c1: '#0000AA', c2: '#FFFFFF' },
  'Blackburn Rovers':              { code: 'BLB', c1: '#009EE0', c2: '#FFFFFF' },
  'Blackpool':                     { code: 'BLA', c1: '#F26522', c2: '#FFFFFF' },
  'Bolton Wanderers':              { code: 'BOL', c1: '#263C84', c2: '#FFFFFF' },
  'Bradford City':                 { code: 'BRA', c1: '#7A263A', c2: '#FDB913' },
  'Doncaster Rovers':              { code: 'DON', c1: '#E30613', c2: '#FFFFFF' },
  'Gillingham':                    { code: 'GIL', c1: '#0057B8', c2: '#FFFFFF' },
  'Grimsby Town':                  { code: 'GRI', c1: '#000000', c2: '#FFFFFF' },
  'Millwall':                      { code: 'MIL', c1: '#001B5E', c2: '#FFFFFF' },
  'Milton Keynes Dons':            { code: 'MKD', c1: '#FFFFFF', c2: '#000000' },
  'Peterborough United':           { code: 'PET', c1: '#0066B3', c2: '#FFFFFF' },
  'Plymouth Argyle':               { code: 'PLY', c1: '#007A33', c2: '#FFFFFF' },
  'Preston North End':             { code: 'PRE', c1: '#FFFFFF', c2: '#000000' },
  'Rotherham United':              { code: 'ROT', c1: '#E30613', c2: '#FFFFFF' },
  'Scunthorpe United':             { code: 'SCU', c1: '#8B1A3A', c2: '#59B7E3' },
  'Southend United':               { code: 'SOU', c1: '#0057B8', c2: '#FFFFFF' },
  'Stockport County':              { code: 'STO', c1: '#0057B8', c2: '#FFFFFF' },
  'Tranmere Rovers':               { code: 'TRA', c1: '#0084D1', c2: '#FFFFFF' },
  'Walsall':                       { code: 'WAL', c1: '#E30613', c2: '#FFFFFF' },
};

// Display names used in headlines and verdicts. Explicit beats a regex:
// "Manchester City" must never collapse to "Manchester".
const SHORT = {
  'Manchester City': 'Man City',
  'Manchester United': 'Man Utd',
  'Tottenham Hotspur': 'Tottenham',
  'Newcastle United': 'Newcastle',
  'West Ham United': 'West Ham',
  'West Bromwich Albion': 'West Brom',
  'Nottingham Forest': 'Forest',
  'Wolverhampton Wanderers': 'Wolves',
  'Brighton & Hove Albion': 'Brighton',
  'Queens Park Rangers': 'QPR',
  'Sheffield Wednesday': 'Sheff Wed',
  'Sheffield United': 'Sheff Utd',
  'AFC Bournemouth': 'Bournemouth',
  'Huddersfield Town': 'Huddersfield',
  'Milton Keynes Dons': 'MK Dons',
  'Peterborough United': 'Peterborough',
  'Preston North End': 'Preston',
  'Scunthorpe United': 'Scunthorpe',
  'Southend United': 'Southend',
  'Stockport County': 'Stockport',
  'Tranmere Rovers': 'Tranmere',
  'Rotherham United': 'Rotherham',
  'Plymouth Argyle': 'Plymouth',
  'Charlton Athletic': 'Charlton',
  'Swansea City': 'Swansea',
  'Hull City': 'Hull',
  'Stoke City': 'Stoke',
  'Cardiff City': 'Cardiff',
  'Norwich City': 'Norwich',
  'Leicester City': 'Leicester',
  'Coventry City': 'Coventry',
  'Reading': 'Reading',
  'Blackburn Rovers': 'Blackburn',
  'Bolton Wanderers': 'Bolton',
  'Derby County': 'Derby',
  'Wycombe Wanderers': 'Wycombe',
  'Oldham Athletic': 'Oldham',
  'Wigan Athletic': 'Wigan',
  'Yeovil Town': 'Yeovil',
  'Grimsby Town': 'Grimsby',
  'Luton Town': 'Luton',
  'Ipswich Town': 'Ipswich',
  'Bradford City': 'Bradford',
};

// Common nicknames, so "Spurs" and "Man U" resolve.
const NICKS = {
  'spurs': 'Tottenham Hotspur',
  'man u': 'Manchester United',
  'man utd': 'Manchester United',
  'man united': 'Manchester United',
  'man city': 'Manchester City',
  'the gunners': 'Arsenal',
  'the reds': 'Liverpool',
  'the blues': 'Chelsea',
  'the toffees': 'Everton',
  'the magpies': 'Newcastle United',
  'the hammers': 'West Ham United',
  'wolves': 'Wolverhampton Wanderers',
  'the baggies': 'West Bromwich Albion',
  'the foxes': 'Leicester City',
  'the seagulls': 'Brighton & Hove Albion',
  'the eagles': 'Crystal Palace',
  'the villa': 'Aston Villa',
  'the black cats': 'Sunderland',
  'the saints': 'Southampton',
  'qpr': 'Queens Park Rangers',
  'sheff weds': 'Sheffield Wednesday',
  'sheff utd': 'Sheffield United',
};

/** Resolve a nickname to a canonical club name, or null. */
function fromNickname(input) {
  return NICKS[String(input || '').toLowerCase().trim()] || null;
}

/** Short display name for headlines, e.g. "EVERY ARSENAL vs MAN CITY GAME". */
function shortDisplay(name) {
  return SHORT[name] || name.replace(/\s+FC$/i, '');
}

// Deterministic fallback palette for any club not listed.
const FALLBACK = ['#ff2bd1', '#00e5ff', '#7c4dff', '#ffd84d', '#ff5e7e', '#3dffab'];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Derive a 3-letter code: use initials, else first 3 letters. */
function deriveCode(name) {
  const words = name.replace(/&/g, '').split(/\s+/).filter(Boolean);
  if (words.length >= 3) return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
  if (words.length === 2) {
    const a = words[0][0];
    const b = words[1].slice(0, 2);
    return (a + b).toUpperCase();
  }
  return name.slice(0, 3).toUpperCase();
}

/** Full club identity, with fallbacks so any team name works. */
function club(name) {
  const known = CLUBS[name];
  if (known) return { name, short: known.code, c1: known.c1, c2: known.c2, known: true };
  const h = hash(name);
  return {
    name,
    short: deriveCode(name),
    c1: FALLBACK[h % FALLBACK.length],
    c2: '#FFFFFF',
    known: false,
  };
}

module.exports = { CLUBS, SHORT, NICKS, club, shortDisplay, fromNickname, deriveCode, hash };

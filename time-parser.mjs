import _ from 'https://cdn.jsdelivr.net/npm/underscore@1.13.8/underscore-esm-min.js';


// Time logic including implicit am/pm


// (easier to write /\d\d/.source than '\\d\\d' throughout_.
const HHMM = /(\d?\d):(\d\d)/.source;
const AMPM = /([ap]\.?m\.?)/.source; // 'A.M', 'AM', 'p.m,', 'PM', etc.
const SPACE = /\s+/.source; // any amount of whitespace, mandatory
const SPACE_OK = /\s*/.source; // any amount of whitespace, optional
const HHMM_AMPM = HHMM + SPACE_OK + AMPM;
const DASH_NO_SPACE = /[—–\-]/.source; // em-dash, en-dash, or hyphen
const DASH = SPACE_OK + DASH_NO_SPACE + SPACE_OK;
const STRING = /(.*)/.source;

export function buildTimeStringPatterns() {

  function pattern(...strings) {
    return new RegExp('^' + strings.join('') + '$', 'i')
  }

  return _.sortBy(
      [
        // e.g. '1:00 Lunch break' or '13:00 Lunch break'
        [pattern(HHMM, SPACE, STRING),
          ['startHH', 'startMM', 'title']],
        // e.g. '1:00pm Lunch break'
        [pattern(HHMM_AMPM, SPACE, STRING),
          ['startHH', 'startMM', 'startAMPM', 'title']],
        // e.g. '1:00-2:00 Lunch break' or  '13:00 - 14:00 Lunch break'
        [pattern(HHMM, DASH, HHMM, SPACE, STRING),
          ['startHH', 'startMM', 'endHH', 'endMM', 'title']],
        // e.g. '1:00pm-2:00pm Lunch break' or  '1:00 p.m. - 2:00PM Lunch break'
        [pattern(HHMM_AMPM, DASH, HHMM_AMPM, SPACE, STRING),
          ['startHH', 'startMM', 'startAMPM', 'endHH', 'endMM', 'endAMPM', 'title']],
        // e.g. '1:00-2:00pm Lunch break'
        [pattern(HHMM, DASH, HHMM_AMPM, SPACE, STRING),
          ['startHH', 'startMM', 'endHH', 'endMM', 'endAMPM', 'title']]
      ],
      // return the least permissive first so as to try the overly generous last
      x => -x[1].length);
}

export function parseEventLineRaw(string) {
  for (let [pattern, fieldNames] of buildTimeStringPatterns()) {
    let result = string.trim().match(pattern);
    if (result) {
      return _.object(fieldNames, _.rest(result));
    }
  }
}

export function parseEventLine(string) {
  let raw = parseEventLineRaw(string);
  if (!raw) throw `"${string}" does not look like a time and event name.`
  let start =  extractTimeFields(raw, 'start');
  let end =  extractTimeFields(raw, 'end');
  let title = raw.title;
  if (!end) return {start, title};
  else return {start, end, title};
}



const timePatterns = {
  numbersOnly: /^(\d?\d):(\d\d) (.*)$/,
  ampm: /^(\d?\d):(\d\d)\s*([ap]\.?m\.?) (.*)$/  // e.g. '1:00pm Lunch break'
};

export function usesAMPM(sequence) {
  return _.every(sequence, ({start, end}) =>
      start.saysAM || start.saysPM ||
      end && (end.saysAM || end && end.saysPM));
}

export function extractTimeFields(parsedEventLine, startOrEnd) {
  let get = (field) => parsedEventLine[startOrEnd + field];
  let hh = get('HH');
  let mm = get('MM');
  if (_.isUndefined(hh) || _.isUndefined(mm)) {
    return undefined;
  }
  let hour = Number(hh);
  let minute = Number(mm);
  const ampm = get('AMPM')
  const saysAM = ampm && (ampm[0]==='a' || ampm[0]==='A') || false;
  const saysPM = ampm && (ampm[0]==='p' || ampm[0]==='P') || false;
  if (ampm)
    if (hour < 1 || hour > 12) throw `${parsedEventLine.title} mixes 24-hour time ${hh}:${mm} with ${ampm}`;
  if (minute > 59) throw `${parsedEventLine.title} has invalid minute ${mm}`;
  switch (hour) {
    case 12: {
      if (saysPM) hour = 12; // 12:00pm is noon
      if (saysAM) hour = 0; // 12:00am is midnight
      break;
    }
    default:
      if (saysPM) {
        hour += 12;
      }
  }
  return {hour, minute, saysAM, saysPM};
}

function count1200Crossings(rawTime) {
  let prevHr = -1;
  let prevMin = -1;
  let countCrossings = 0;
  for (let {hour, minute} of rawTime) {
    if (hour < prevHr || hour===prevHr && minute < prevMin) {
      countCrossings++;
    }
    prevHr = hour;
    prevMin = minute;
  }
  return countCrossings;
}

function destructivelyAdjustFor1200Crossings(originalTimes, initialAdjustment=0) {
  let adjustment = initialAdjustment;
  let prevHr = -1;
  let prevMin = -1;
  for (let times of originalTimes) {
    let {hour, minute} = times;
    if (hour < prevHr || hour===prevHr && minute < prevMin) {
      adjustment += 12;
    }
    prevHr = hour;
    prevMin = minute;
    times.hour = hour+adjustment;
  }
}

export function adjustForAMPM(stringSequence, disambiguationMode) {
  // returns parsed lines with times up to 24 hours (or up to 36 if disambiguationMode='startsPM'
  // or throws exception
  let adjustment = 0;
  const rawSequence = _.compact(stringSequence).map(parseEventLine);
  let allStartAndEndTimes = [];
  for (let {start, end} of rawSequence) {
    allStartAndEndTimes.push(start);
    if (end) allStartAndEndTimes.push(end);
  }
  // These will be destructively modified so that rawSequence changes in place.
  if (disambiguationMode==='guessAMPM' && !usesAMPM(rawSequence)) {
    const countCrossings = count1200Crossings(allStartAndEndTimes);
    switch (countCrossings) {
      case 0: // guess whether it's all in the afternoon or morning
        if (rawSequence[0].start.hour >= 9) {
          disambiguationMode = 'startsAM';
        } else {
          disambiguationMode = 'startsPM';
        }
        break;
      case 1: // guess that it crosses noon, not midnight
        disambiguationMode = 'startsAM';
        break;
      default:
        throw `Either keep all events within a day's span to or add am/pm to clarify: this crosses 12:00 ${countCrossings} times!`
    }
  }
  if (disambiguationMode === 'startsPM') {
    adjustment = 12;
  }
  destructivelyAdjustFor1200Crossings(allStartAndEndTimes, adjustment);
  return rawSequence; // as modified
}
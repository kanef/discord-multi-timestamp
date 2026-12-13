import {adjustForAMPM} from './time-parser.mjs';

/* @returns startsAM, startsPM, guessAMPM */
export function get12hrDisambiguationMode() {
  const buttons = document.getElementsByName('AMPM');
  for (const button of buttons) {
    // There can be only one (radio button chosen).
    if (button.checked) {
      return button.id;
    }
  }
}

export function parseSchedule(string, date) {
  return adjustForAMPM(string.split('\n'), get12hrDisambiguationMode())
      .map(info => {
        info.timeObjects = {};
        info.timeObjects.start = date.hour(info.start.hour).minute(info.start.minute);
        if (info.end) {
          info.timeObjects.end = date.hour(info.end.hour).minute(info.end.minute);
        }
        return info;
      });
}

export function generateOutput(schedule) {
  function getTime(object, startOrEnd='start') {
    return object.timeObjects[startOrEnd].valueOf()/1000;
  }
  const outputLines = [];
  outputLines.push(`**<t:${getTime(schedule[0])}:F>**`);
  outputLines.push(`_(starts at ${schedule[0].timeObjects.start.format('h:mma')} ${getTimezone().split('/')[1].replace(/_/g, ' ')} time, but all times were [converted](${window.location.href}) so that Discord in your own timezone)._`);
  outputLines.push('');
  for (const event of schedule) {
    let times = (!event.timeObjects.end ?
            `<t:${getTime(event)}:t>`
            : `<t:${getTime(event, 'start')}:t> – <t:${getTime(event, 'end')}:t>`
    );
    outputLines.push(`* ${times} ${event.title} (<t:${getTime(event)}:R>)`);
  }
  return outputLines.join('\n');
}

export function update() {
  const date = getDate();
  if (!date) {
    showDateBlank();
    return;
  } else if (!date.isValid()) {
    showDateError();
    return;
  } else {
    showDateParsed(date);
  }
  try {
    let inputSchedule = document.getElementById('input').value;
    inputSchedule = inputSchedule && inputSchedule.trim() || '';
    const parsedSchedule = inputSchedule && parseSchedule(inputSchedule, date);
    if (!inputSchedule) {
      showScheduleBlank();
    } else if (!parsedSchedule) {
      showScheduleError();
    } else {
      showScheduleParsed(parsedSchedule);
      document.getElementById('output').value = generateOutput(parsedSchedule);
    }
  } catch (e) {
    showScheduleError(e);
  }
}

export function showDateBlank() {
  document.getElementById('step1').className = 'ready stepNumber'; // Turn circlular step number red
  let section = document.getElementById('date-result');
  section.innerHTML = ``;
}

export function showDateError() {
  document.getElementById('step1').className = 'error stepNumber'; // Turn circlular step number red
  let section = document.getElementById('date-result');
  section.className = 'error result';
  section.innerHTML = `Try one of the following date formats:
    <ul>
    <li>${generateExampleDates().join('<li>')}
  </ul>
  Not all date formats are supported. There are too many, and some invite confusion;
   e.g. 3/4 means March 4 in the U.S. and April 3 in the U.K.
      
      `;
}

export function showDateParsed(date) {
  document.getElementById('step1').className = 'success stepNumber'; // Turn circlular step number red
  let section = document.getElementById('date-result');
  section.className = 'success result';
  section.innerHTML = 'aka <b>' + date.format('dddd, D MMMM') + '</b> aka <b>' + date.format('YYYY-MM-DD') + '</b>.';
}


export function showScheduleBlank() {
  document.getElementById('step2').className = 'ready stepNumber'; // Turn circlular step number red
  let section = document.getElementById('schedule-result');
  section.innerHTML = ``;
}

export function showScheduleError(errorMessage) {
  document.getElementById('step2').className = 'error stepNumber'; // Turn circlular step number red
  let section = document.getElementById('schedule-result');
  section.className = 'error result';
  section.innerHTML = errorMessage ||
      `Make sure each line follows one of the following schedule formats:
    <ul>
    <li>9:30 Event name
    <li>9:30am Event name
    <li>18:30 Event name
    <li>9:30pm Event name
  </ul>
 `;
}

export function showScheduleParsed(schedule) {
  document.getElementById('step2').className = 'success stepNumber'; // Turn circlular step number red
  document.getElementById('step3').className = 'ready stepNumber';
  let section = document.getElementById('schedule-result');
  section.className = 'success result';
  const tz = getTimezone();
  const first = schedule[0];
  const last = schedule[schedule.length-1];
  const format1 = "h:mma MMM D";
  const format2 = "YYYY-MM-DD HH:mm";
  // Preview. Does not bother to include end, if any.
  section.innerHTML = `
<div>1.                  ${first.timeObjects.start.format(format1)} ${tz} (${first.timeObjects.start.utc().format(format2)} UTC)</div>
<div>...</div>
<div>${schedule.length}. ${last.timeObjects.start.format(format1)} ${tz} (${last.timeObjects.start.utc().format(format2)} UTC)</div>
      `;
}

export function showCopySuccess() {
  document.getElementById('step3').className = 'success stepNumber';
  document.getElementById('step4').className = 'ready stepNumber';
  let section = document.getElementById('copy-result');
  section.className = 'success result';
  section.innerHTML = `Copied`;
}

export function showCopyFailure() {
  document.getElementById('step3').className = 'error stepNumber';
  document.getElementById('step4').className = 'stepNumber';
  let section = document.getElementById('copy-result');
  section.className = 'error result';
  section.innerHTML = `Oops. You'll need to select the text and give a Copy command manually.`;
}

export function generateExampleDates() {
  return acceptedDateInputFormats.map((string) => sampleDate.format(string));
}

export function getParam(paramName) {
  return new URLSearchParams(window.location.search).get(paramName);
}

export function getDefaultTZ() {
  return getParam('defaultTZ') || new Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const tz2part = new Map();

export function initializeTZMenu() {
  Intl.supportedValuesOf('timeZone').forEach(name => {
    const [region, city] = name.split('/'); // e.g. 'America', 'Los_Angeles'
    if (!tz2part.has(region)) {
      tz2part.set(region, []);
    }
    tz2part.get(region).push(city);
  });
  setPulldownContents('timezone-region', tz2part.keys(), getDefaultTZ().split('/')[0]);
  populateCitiesFromRegion();
  document.getElementById('timezone-region').addEventListener('change', populateCitiesFromRegion);
  document.getElementById('timezone-region').addEventListener('change', update);
  document.getElementById('timezone-city').addEventListener('change', update);
}

export function populateCitiesFromRegion() {
  const selectedRegion = document.getElementById('timezone-region').value;
  setPulldownContents('timezone-city', tz2part.get(selectedRegion), getDefaultTZ().split('/')[1]);
}

export function getTimezone() {
  return document.getElementById('timezone-region').value + '/' + document.getElementById('timezone-city').value;
}

export function setPulldownContents(pulldownId, contents, defaultValue) {
  const select = document.getElementById(pulldownId);
  select.innerHTML = '';
  for (const item of contents) {
    const option = document.createElement("option");
    option.text = item;
    option.value = item;
    if (item === defaultValue) {
      option.selected = true;
    }
    select.appendChild(option);
  }
}

export function initialize() {
  initializeTZMenu();
  document.getElementById('dateField').placeholder = `e.g. "${sampleDate.format('MMMM D')}" will work, or "${sampleDate.format('YYYY-MM-DD')}"`
  update();
}

const defaultDateInputFormat = 'D MMMM YYYY';
const acceptedDateInputFormats = [defaultDateInputFormat, 'MMMM D', 'MMMM D, YYYY', 'D MMMM', 'YYYY-MM-DD'];
const timeLoaded = new dayjs();
const thisYear = timeLoaded.year();
const illAdvisedDefaultYear = new dayjs('Feb 28', 'M D').year();
const sampleDate = new dayjs().startOf('year').endOf('month').hour(12); // hopefully will be reasonable when timezone is off from local

export function getDate() {
  let string = document.getElementById('dateField').value;
  let timezone = getTimezone();
  if (string==='') {
    return null;
  }
  try {
    let parsed = dayjs.tz(string, timezone);
    // Default year to this year or next year, whichever is in the future
    if (parsed.year() < thisYear && parsed.year() === illAdvisedDefaultYear) {
      parsed = parsed.year(thisYear);
      if (parsed.diff(timeLoaded) < 0) {
        parsed = parsed.add(1, 'year');
      }
    }
    return parsed;
  } catch {
    return dayjs(string); // will return .isValid()===false but dayjs.tz throws exception
  }
}

export function setDate(object) {
  document.getElementById('dateField').value = object.format(defaultDateInputFormat);
  update();
}

export function adjust(increment, unit) {
  let current = getDate();
  if (!current || !current.isValid()) current = dayjs.tz().startOf('day');
  setDate(current.add(increment, unit));
}

export function setSchedule(content) {
  document.getElementById('input').value = content;
  update();
}

export const example = `11:00 morning event
12:00 lunch break
1:30 afternoon event 1
2:30 afternoon event 2`;


export function copyOutput() {
  const promise = navigator.clipboard.writeText(document.getElementById('output').value);
  promise.then(showCopySuccess).catch(showCopyFailure);
}

export function pasteInput() {
  navigator.clipboard
      .readText()
      .then(
          (clipText) => setSchedule(clipText)
      );
}

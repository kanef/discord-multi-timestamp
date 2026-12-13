import _ from 'https://cdn.jsdelivr.net/npm/underscore@1.13.8/underscore-umd-min.js';
import {
  adjustForAMPM,
  buildTimeStringPatterns,
  extractTimeFields,
  parseEventLine,
  parseEventLineRaw,
  usesAMPM
} from '../time-parser.mjs';

describe('Timestamp conversion', function() {
  let patterns;

  beforeEach(function() {
    patterns = buildTimeStringPatterns();
  });

  describe('event line parser', function() {

    it('should require a start time', function() {
      for (let pattern of patterns) {
        expect(pattern[1]).toContain('startHH');
        expect(pattern[1]).toContain('startMM');
      }
    });

    it('should accept an end time', function() {
      expect(_.flatten(_.map(patterns, p => p[1]))).toContain('endHH');
    });

    it('should detect a.m. and p.m.', function() {
      function ampm (...strings) {
        return usesAMPM(_.map(strings, parseEventLine));
      }
      expect(ampm('1:00 Test')).toBeFalsy();
      expect(ampm('1:00pm Test')).toBeTruthy();
      expect(ampm('1:00 p.m. Test')).toBeTruthy();
      expect(ampm('1:00 am Test')).toBeTruthy();
      expect(ampm('1:00am Test')).toBeTruthy();
      expect(ampm('1:00 a.m. Test')).toBeTruthy();
      expect(ampm('13:00 Test')).toBeFalsy();
    });

    it('should parse start or end time', function() {
      function extract(eventLine, startOrEnd) {
        return extractTimeFields(parseEventLineRaw(eventLine), startOrEnd);
      }
      expect(extract('1:00 Test', 'start')).toEqual({hour: 1, minute: 0, saysAM: false, saysPM: false});
      expect(extract('1:00 a.m. Test', 'start')).toEqual({hour: 1, minute: 0, saysAM: true, saysPM: false});
      expect(extract('1:00 p.m. Test', 'start')).toEqual({hour: 13, minute: 0, saysAM: false, saysPM: true});
      expect(extract('12:00 p.m. Test', 'start')).toEqual({hour: 12, minute: 0, saysAM: false, saysPM: true});
      expect(extract('12:00 a.m. Test', 'start')).toEqual({hour: 0, minute: 0, saysAM: true, saysPM: false});
      expect(extract('1:00 p.m. Test', 'end')).toBeFalsy();
      expect(extract('1:00 p.m. — 2:00pm Test', 'end')).toEqual({hour: 14, minute: 0, saysAM: false, saysPM: true});
      expect(extract('1:00 — 2:00PM Test', 'end')).toEqual({hour: 14, minute: 0, saysAM: false, saysPM: true});
      // should accept non-breaking space and tab as whitespace (due to regexp \s)
      expect(extract('11:00 a.m. — \u00A0 \t 2:00PM Test', 'end')).toEqual({hour: 14, minute: 0, saysAM: false, saysPM: true});
    });

    it('should parse all test cases', function() {
      function expectParsedValueOfEachOfThese(examples) {
        let allResults = _.map(examples, parseEventLine);
        // 1. Make sure they all return the same thing.
        for (let result of _.rest(allResults)) {
          expect(result).toEqual(_.first(allResults),
              'all of these should parse to the same thing as ' + _.first(examples));
        }
        // 2. Pass that thing as am expectation .toEqual() to make sure it's the expected result.
        return expect(_.first(allResults))
      }

      expectParsedValueOfEachOfThese(
       [
           '1:30 Lunch break',
           '1:30    Lunch break',
           '   1:30 Lunch break',
           '  1:30  Lunch break   '
       ]
      ).toEqual({title: 'Lunch break', start: {hour: 1, minute: 30, saysAM: false, saysPM: false }});
      expectParsedValueOfEachOfThese(
          [
            '1:30pm Lunch break',
            '1:30 pm  Lunch break',
            '1:30 p.m.  Lunch break',
            '1:30 P.M.  Lunch break',
            '1:30 PM  Lunch break',
          ]
      ).toEqual({title: 'Lunch break', start: {hour: 13, minute: 30, saysAM: false, saysPM: true}});
      expectParsedValueOfEachOfThese(
          [
            '11:00am—1:30pm Lunch break',
            '11:00am\u00A0—\u00A01:30pm Lunch break',
            '11:00am — 1:30 pm  Lunch break',
            '  11:00 AM - 1:30 p.m.  Lunch break',
            ' 11:00a.m.   - 1:30 P.M.  Lunch break',
            '11:00AM \t - \t 1:30 PM  Lunch break',
          ]
      ).toEqual({title: 'Lunch break',
        start: {hour: 11, minute: 0, saysAM: true, saysPM: false},
        end: {hour: 13, minute: 30, saysAM: false, saysPM: true}});
    });

    it('should detect certain errors within a line', function() {
      expect(()=>parseEventLine('13:00pm Fake Event#1')).toThrow('Fake Event#1 mixes 24-hour time 13:00 with pm');
      expect(()=>parseEventLine('13:65 Fake Event#2')).toThrow('Fake Event#2 has invalid minute 65');
      expect(()=>parseEventLine('1:65pm Fake Event#3')).toThrow('Fake Event#3 has invalid minute 65');
    });

  });

  describe('schedule parser', function() {

    function expectParsedValueOfOfThese(sequenceOfLines, ampm='guessAMPM') {
      return expect(adjustForAMPM(sequenceOfLines, ampm));
    }

    it('should parse with AM/PM', function() {
      expectParsedValueOfOfThese(
          [
            '11:15am Morning session',
            '12:30pm Lunch break',
            '1:45 PM Afternoon session 1',
            '2:00 PM Afternoon session 2',
          ]
      ).toEqual([
            {title: 'Morning session', start: {hour: 11, minute: 15, saysAM: true, saysPM: false}},
            {title: 'Lunch break', start: {hour: 12, minute: 30, saysAM: false, saysPM: true}},
            {title: 'Afternoon session 1', start: {hour: 13, minute: 45, saysAM: false, saysPM: true}},
            {title: 'Afternoon session 2', start: {hour: 14, minute: 0, saysAM: false, saysPM: true}},

          ]
      );

    });

    it('should guess AM/PM', function() {
      expectParsedValueOfOfThese(
          [
            '11:30 Lunch break',
            '1:00  Afternoon session 1',
            '2:00  Afternoon session 2',
          ],
          'guessAMPM'
      ).toEqual([
            {title: 'Lunch break', start: {hour: 11, minute: 30, saysAM: false, saysPM: false}},
            {title: 'Afternoon session 1', start: {hour: 13, minute: 0, saysAM: false, saysPM: false}},
            {title: 'Afternoon session 2', start: {hour: 14, minute: 0, saysAM: false, saysPM: false}},
          ]
      );
      expectParsedValueOfOfThese(
          [
            '12:30 Lunch break',
            '1:45  Afternoon session 1',
            '2:00  Afternoon session 2',
          ],
          'guessAMPM'
      ).toEqual([
            {title: 'Lunch break', start: {hour: 12, minute: 30, saysAM: false, saysPM: false}},
            {title: 'Afternoon session 1', start: {hour: 13, minute: 45, saysAM: false, saysPM: false}},
            {title: 'Afternoon session 2', start: {hour: 14, minute: 0, saysAM: false, saysPM: false}},
          ]
      );

      expectParsedValueOfOfThese(
          [
            '6:30 Dinner break',
            '8:00  Evening session 1',
            '9:00  Evening session 2',
          ],
          'guessAMPM'
      ).toEqual([
            {title: 'Dinner break', start: {hour: 18, minute: 30, saysAM: false, saysPM: false}},
            {title: 'Evening session 1', start: {hour: 20, minute: 0, saysAM: false, saysPM: false}},
            {title: 'Evening session 2', start: {hour: 21, minute: 0, saysAM: false, saysPM: false}},
          ]
      );

    });


    it('should parse schedules with am/pm', function() {
      expectParsedValueOfOfThese(
          [
            '11:30am Lunch break',
            '1:00pm  Afternoon session 1',
            '2:00 PM  Afternoon session 2',
          ],
          'guessAMPM'
      ).toEqual([
            {title: 'Lunch break', start: {hour: 11, minute: 30, saysAM: true, saysPM: false}},
            {title: 'Afternoon session 1', start: {hour: 13, minute: 0, saysAM: false, saysPM: true}},
            {title: 'Afternoon session 2', start: {hour: 14, minute: 0, saysAM: false, saysPM: true}},
          ]
      );
    });

    it('should reject long ambiguous schedules', function() {
     expect(()=> adjustForAMPM(
          [
            '11:30 Eleven thirty',
            '2:00  Two',
            '1:00  One',
            '4:00  Four',
            '3:00  Three',
          ],
          'guessAMPM'
      )).toThrow("Either keep all events within a day's span to or add am/pm to clarify: this crosses 12:00 3 times!");
    });

    it('should accept long schedules if disambiguated with am/pm', function() {
      expect(()=> adjustForAMPM(
          [
            '11:30am Eleven thirty',
            '2:00pm  Two',
            '1:00pm  One',
            '4:00pm  Four',
            '3:00am  Three',
          ],
          'guessAMPM'
      )).not.toThrow();
    });

  })

});



import _ from 'underscore';
import {buildTimeStringPatterns, parseEventLine, parseEventLineRaw, usesAMPM, extractTimeFields} from '../time-parser.mjs';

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
      expect(usesAMPM(['1:00 Test'])).toBeFalsy();
      expect(usesAMPM(['1:00pm Test'])).toBeTruthy();
      expect(usesAMPM(['1:00 p.m. Test'])).toBeTruthy();
      expect(usesAMPM(['1:00 am Test'])).toBeTruthy();
      expect(usesAMPM(['1:00am Test'])).toBeTruthy();
      expect(usesAMPM(['1:00 a.m. Test'])).toBeTruthy();
      expect(usesAMPM(['13:00 Test'])).toBeFalsy();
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
    });

  });

  xdescribe('schedule parser', function() {

    it('should pass various test cases', function() {
      expectParsedValueOfEachOfThese(
          [
            '12:30 Lunch break',
            '1:45  Afternoon session 1',
            '2:00  Afternoon session 2',
          ]
      ).toEqual()

    });


    it('should parse schedules with am/pm', function() {

    });

    it('should detect out-of-order lines', function() {

    });

    it('should reject long ambiguous schedules', function() {

    });


    it('should accept long schedules if disambiguated with am/pm', function() {

    });

  })

});


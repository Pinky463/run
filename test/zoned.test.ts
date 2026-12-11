import { describe, expect, it } from 'vitest';
import { plansFromZoned, workoutFromDescription, ZonedError } from '../src/import/zonedSession';
import { planFormHtml, planPageHtml, draftFor } from '../src/ui/planPage';

// A calendar file shaped like Zoned's "Export → Calendar" of one workout (text from its
// open workout catalogue, CC BY 4.0), with a folded line and escaped commas, as real ones have.
const single = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:zoned-app',
  'BEGIN:VEVENT',
  'UID:abc',
  'SUMMARY:[Zoned] Classic 30/30',
  'DTSTAMP:20261211T090000Z',
  'DTSTART:20261214T063000Z',
  'DESCRIPTION:VO2max session with short intervals: 30 seconds fast / 30 secon',
  '\tds slow.\\n\\n=== WARMUP ===\\n- Progressive jog\\n- Drills and 4x progressive acc',
  '\telerations\\n\\n=== MAIN SET ===\\n- 2x(12x 30s VO2max / 30s recovery) (Z5)\\n\\n=== C',
  '\tOOLDOWN ===\\n- Recovery jog\\n\\n=== TIPS ===\\n- Run at VO2max pace or slightly above\\n- ',
  "\tDon't walk during recovery\\, keep jogging",
  'CATEGORIES:Running,Workout,vma_intervals',
  'STATUS:CONFIRMED',
  'DURATION:PT1H5M',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

let n = 0;
const id = () => `z${++n}`;

describe('Zoned workout import', () => {
  it('turns one workout into one plan with its name, day, type, time and text', () => {
    const [p, ...rest] = plansFromZoned(single, id);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ date: '2026-12-14', name: 'Classic 30/30', type: 'Intervals', distance: 0, minutes: 65 });
    expect(p.workout?.about).toEqual(['VO2max session with short intervals: 30 seconds fast / 30 seconds slow.']);
    expect(p.workout?.parts).toEqual([
      { title: 'Warm-up', items: ['Progressive jog', 'Drills and 4x progressive accelerations'] },
      { title: 'Main set', items: ['2x(12x 30s VO2max / 30s recovery) (Z5)'] },
      { title: 'Cool-down', items: ['Recovery jog'] },
      { title: 'Tips', items: ['Run at VO2max pace or slightly above', "Don't walk during recovery, keep jogging"] },
    ]);
  });

  it('reads a session from a Zoned plan calendar (all-day, time in the title)', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'SUMMARY:Steady run - 50min [Z2]',
      'DTSTART;VALUE=DATE:20261216',
      'DTEND;VALUE=DATE:20261216',
      'DESCRIPTION:Week: W2\\nDay: Wed\\nDuration: 50 min\\n\\nEasy aerobic run.\\n\\n--- Main set ---\\n• Steady jog (40min) [Z2]',
      'CATEGORIES:Running,Workout,endurance',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:Core - 30min [Renfo]',
      'DTSTART;VALUE=DATE:20261217',
      'CATEGORIES:Strength,Workout,strength',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const plans = plansFromZoned(ics, id);
    expect(plans).toHaveLength(1); // strength is left out
    expect(plans[0]).toMatchObject({ date: '2026-12-16', name: 'Steady run', type: 'Easy', minutes: 50 });
    expect(plans[0].workout).toEqual({ about: ['Easy aerobic run.'], parts: [{ title: 'Main set', items: ['Steady jog (40min) [Z2]'] }] });
  });

  it('keeps French headings as they are', () => {
    expect(workoutFromDescription('Séance.\n\n=== ÉCHAUFFEMENT ===\n- Footing')?.parts[0].title).toBe('Échauffement');
  });

  it('explains files that are not a Zoned workout', () => {
    expect(() => plansFromZoned('{"weeks":[]}', id)).toThrow(ZonedError);
    expect(() => plansFromZoned('BEGIN:VCALENDAR\nEND:VCALENDAR', id)).toThrow(/No run or swim/);
  });

  it('shows the workout at the top of the plan form, and an Import button on Plan', () => {
    const [p] = plansFromZoned(single, id);
    const html = planFormHtml(draftFor(p), '', new Date(2026, 11, 11).getTime(), [p]);
    expect(html).toContain('<h3>Main set</h3><ul><li>2x(12x 30s VO2max / 30s recovery) (Z5)</li></ul>');
    expect(html.indexOf('class="form-section workout"')).toBeLessThan(html.indexOf('plan-type-label'));
    expect(planFormHtml(draftFor({ ...p, workout: undefined }), '', 0, [])).not.toContain('form-section workout');
    expect(planPageHtml([], [], { year: 2026, month: 11, open: true }, 0)).toContain('data-action="import-zoned"');
  });
});

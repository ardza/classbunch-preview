/* ===========================================================================================
   SCHOOL CALENDAR DATA: this is the one file to edit when the district changes a date.
   (Mrs. Ardagna can also fix any date in the page itself: Countdown page > "Edit dates".
    Those edits are saved in this browser only and never change this file.)

   District: Cajon Valley Union School District, El Cajon, California (cajonvalley.net)
   All dates are plain calendar dates, YYYY-MM-DD, in Pacific time. A multi-day entry is start..end, both included.
   Weekends are never school days, so they do not need to be listed.

   VERIFIED against the district's board-approved calendar PDF (read directly, page image checked day by day):
     https://resources.finalsite.net/images/v1767995661/cajonvalleynet/euplxj048hihspqgf0rm/2026_27Calendar_100725.pdf
     "CAJON VALLEY UNION SCHOOL DISTRICT, SCHOOL YEAR CALENDAR 2026-2027, Board Approved: 10/07/2025"
   and cross-checked on the district's own site (December 2026 events: Winter Holidays - No School, Dec 21 - Jan 11):
     https://www.cajonvalley.net/school-information/school-calendar
   Cross-check: counting weekdays between the first and last student day minus every day off below gives 180 school days.
   =========================================================================================== */
window.MA_CALENDAR = {
  district: 'Cajon Valley Union School District',
  place: 'El Cajon, California',
  schoolYear: '2026-27',
  timezone: 'America/Los_Angeles',
  sourceTitle: 'CVUSD School Year Calendar 2026-2027 (Board approved Oct 7, 2025)',
  sourceUrl: 'https://resources.finalsite.net/images/v1767995661/cajonvalleynet/euplxj048hihspqgf0rm/2026_27Calendar_100725.pdf',
  districtPageUrl: 'https://www.cajonvalley.net/school-information/school-calendar',
  asOf: '2026-12-01',            // the day these dates were last checked against the sources above
  firstDay: '2026-08-13',        // first day of school for students
  lastDay: '2027-06-15',         // last day of school for students (a minimum day)

  /* Breaks: runs of no-school weekdays. start = first day OFF, end = last day OFF.
     The "last school day before" and "first day back" are worked out automatically from the days off. */
  breaks: [
    { id: 'thanksgiving', name: 'Thanksgiving Break', start: '2026-11-20', end: '2026-11-27', note: 'No school Fri Nov 20; Thanksgiving Thu Nov 26; Fall Holiday Fri Nov 27' },
    { id: 'winter', name: 'Winter Break', start: '2026-12-21', end: '2027-01-11', note: 'Winter Holidays, Dec 21 - Jan 11 (Jan 11 is an all-staff professional development day, so students return Tue Jan 12)' },
    { id: 'spring', name: 'Spring Break', start: '2027-03-22', end: '2027-04-02', note: 'Spring Holiday Fri Mar 26' }
  ],

  /* Single days off that are not part of a break (long weekends). */
  holidays: [
    { id: 'labor', name: 'Labor Day', date: '2026-09-07' },
    { id: 'oct2', name: 'No School', date: '2026-10-02' },
    { id: 'veterans', name: 'Veterans Day', date: '2026-11-11' },
    { id: 'mlk', name: 'Martin Luther King Jr. Day', date: '2027-01-18' },
    { id: 'lincoln', name: "Lincoln's Birthday", date: '2027-02-08' },
    { id: 'presidents', name: "Presidents' Day", date: '2027-02-15' },
    { id: 'memorial', name: 'Memorial Day', date: '2027-05-31' }
  ],

  /* FYI only (not used in the counting): every Monday is a minimum day for all students (except holidays) and
     the last school day is a minimum day. Elementary parent-conference minimum days: Nov 9-19, 2026. */
  notes: [
    'Every Monday (except holidays) and the last school day are minimum days for all students.',
    'Elementary students also have minimum days during parent conferences, Nov 9-19, 2026.'
  ]
};

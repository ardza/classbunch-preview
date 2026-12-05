/* ===========================================================================================
   SCHOOL CALENDAR DATA: this is the one file to edit when the district changes a date.
   (Mrs. Ardagna can also fix any date in the page itself: Countdown page > "Edit dates".
    When you are signed in, those edits are saved to your account so they follow you. When you are signed out, they stay on this device. They never change this file.)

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
  mondayMinimum: true,           // official calendar: "Minimum Days for All Students: Every Monday (except Holidays) and the Last Day"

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


/* Same shape, one object per district. MA_CALENDAR stays the Cajon default so older pages and tests keep working. */
window.MA_CALENDARS = { cajon: window.MA_CALENDAR };
window.MA_CALENDAR.changeNote = 'Winter Break runs Dec 21 – Jan 11 on the district calendar (Jan 11 is an all-staff professional development day), so students are back Tue Jan 12. Some other websites list Jan 8 as the end of the break; that is the last weekday of the holiday week, not the first day of school.';

/* Ramona Unified School District, Ramona, California (ramonausd.net)
   VERIFIED against the district’s board-approved calendar PDF (downloaded, text extracted, dates checked):
     https://drive.google.com/file/d/1eYJZKKTDrsy8oQYKh4aVay4VPY4zvfwA/view
     "RAMONA UNIFIED SCHOOL DISTRICT, 2026-2027 School Calendar, Board Approved: August 14, 2025"
   Cross-check: weekdays between the first and last student day, minus every day off below, give 180 school days
   (the total printed on the PDF). Oct 12 is a staff development / non-student day and is included so the count is 180. */
window.MA_CALENDARS.ramona = {
  district: 'Ramona Unified School District',
  place: 'Ramona, California',
  schoolYear: '2026-27',
  timezone: 'America/Los_Angeles',
  sourceTitle: 'RUSD School Year Calendar 2026-2027 (Board approved Aug 14, 2025)',
  sourceUrl: 'https://drive.google.com/file/d/1eYJZKKTDrsy8oQYKh4aVay4VPY4zvfwA/view',
  districtPageUrl: 'https://www.ramonausd.net/en-US/district-calendars-fc057502',
  asOf: '2026-12-03',
  firstDay: '2026-08-24',
  lastDay: '2027-06-10',
  changeNote: 'Winter Break runs Dec 21 – Jan 1 on the district calendar, so students are back Mon Jan 4.',
  breaks: [
    { id: 'thanksgiving', name: 'Fall Break / Thanksgiving Recess', start: '2026-11-23', end: '2026-11-27', note: 'No school Mon Nov 23 through Fri Nov 27' },
    { id: 'winter', name: 'Winter Break', start: '2026-12-21', end: '2027-01-01', note: 'Winter Break, Dec 21 – Jan 1 (students return Mon Jan 4)' },
    { id: 'spring', name: 'Spring Break', start: '2027-03-29', end: '2027-04-02', note: 'Spring Holiday is Fri Mar 26, just before the break' }
  ],
  holidays: [
    { id: 'labor', name: 'Labor Day', date: '2026-09-07' },
    { id: 'oct12', name: 'Staff Development Day', date: '2026-10-12' },
    { id: 'veterans', name: 'Veterans Day', date: '2026-11-11' },
    { id: 'admissions', name: 'Admissions Day', date: '2026-11-20' },
    { id: 'mlk', name: 'Martin Luther King Jr. Day', date: '2027-01-18' },
    { id: 'lincoln', name: "Lincoln's Birthday", date: '2027-02-12' },
    { id: 'presidents', name: "Presidents' Day", date: '2027-02-15' },
    { id: 'springHoliday', name: 'Spring Holiday', date: '2027-03-26' },
    { id: 'memorial', name: 'Memorial Day', date: '2027-05-31' }
  ],
  notes: [
    'Oct 12, 2026 is a staff development day (no school for students).',
    'TK–6 parent conference days Oct 26–30 are minimum days, not days off.'
  ]
};

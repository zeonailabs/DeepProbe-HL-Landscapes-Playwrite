'use strict';
// Builds the self-contained HTML report in Reports/ once every reporter has finished.
// Playwright calls onExit after all reporters' onEnd, so the json reporter's file is complete by then.
const fs = require('fs');
const path = require('path');
const { generateReport } = require('./report-builder.js');

const jsonPath = () => path.join(process.cwd(), '_temp-results.json');

class HtmlReportReporter {
  onBegin() {
    // Never build a report from an older run's results.
    try { fs.unlinkSync(jsonPath()); } catch (_) {}
  }

  async onExit() {
    await generateReport();
  }

  printsToStdio() {
    return false;
  }
}

module.exports = HtmlReportReporter;

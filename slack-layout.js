const generateCustomLayout = (stats) => {
  const buildUrl = process.env.GITHUB_RUN_ID
    ? `<${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}|See complete report>`
    : '';

  const headerContent = [
    `*Suite Execution Completed:*`,
    `Name: *${process.env.TEST_SUITE_NAME || 'Orthocell'}*`,
    `Config: chrome | desktop | 1920x1080`,
    buildUrl
  ].filter(line => line !== '').join('\n');

  const blocks = [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: headerContent,
      },
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `✅ *Passed: ${stats.passed}* ❌ *Failed: ${stats.failed}* ⚠️ *Errors: ${stats.errors || 0}*`,
      },
    }
  ];

  if (stats.failed > 0) {
    const failedTestList = stats.failures.map((f) => {
        const rawName = f.name || f.title || f.suite || 'Test Case';

        const cleanName = rawName.includes('>')
            ? rawName.split('>').pop().trim()
            : rawName;

        return `• ${cleanName}`;
    }).join('\n');

    blocks.push(
      { type: 'divider' },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Failed Tests:*\n${failedTestList}`,
        },
      }
    );
  }

  return blocks;
};

export default generateCustomLayout;

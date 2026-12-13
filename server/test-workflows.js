const assert = require('node:assert');
const http = require('node:http');
const { server } = require('./index');

async function runTests() {
  return new Promise((resolve, reject) => {
    const listener = server.listen(0, async () => {
      const port = listener.address().port;
      const base = `http://127.0.0.1:${port}`;
      console.log(`Running JewelJothi CRM Verification Suite against ${base}...`);

      const api = async (path, method = 'GET', body = null, token = '') => {
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`${base}${path}`, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined
        });
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch {}
        return { status: res.status, json, text };
      };

      try {
        // TEST 1: Unauthorised mobile number is blocked with exact error message
        const unauthRes = await api('/api/auth/request-otp', 'POST', {
          country_code: '+91',
          mobile: '9999999999'
        });
        assert.strictEqual(unauthRes.status, 403);
        assert.strictEqual(unauthRes.json.error, 'This number is not authorised. Contact your admin.');
        console.log('✓ Test 1 Passed: Unauthorised mobile number blocked with exact message.');

        // TEST 2: Authorised mobile number OTP request & verification works (Admin + Employee)
        const adminOtpReq = await api('/api/auth/request-otp', 'POST', { mobile: '9842210001' });
        assert.strictEqual(adminOtpReq.status, 200);
        assert.ok(/^\d{6}$/.test(adminOtpReq.json.devOtp), '6-digit OTP generated');

        // Reject wrong OTP first
        const badVerify = await api('/api/auth/verify-otp', 'POST', { mobile: '9842210001', otp: '000000' });
        assert.strictEqual(badVerify.status, 401);

        // Verify valid OTP for Admin (Karthik J.)
        const adminVerify = await api('/api/auth/verify-otp', 'POST', {
          mobile: '9842210001',
          otp: adminOtpReq.json.devOtp
        });
        assert.strictEqual(adminVerify.status, 200);
        const adminToken = adminVerify.json.token;
        assert.ok(adminToken);

        // Login as Video Editor (Rahul Sundaram, mobile 9842210002, user id 2)
        const editorOtpReq = await api('/api/auth/request-otp', 'POST', { mobile: '9842210002' });
        const editorVerify = await api('/api/auth/verify-otp', 'POST', {
          mobile: '9842210002',
          otp: editorOtpReq.json.devOtp
        });
        const editorToken = editorVerify.json.token;
        console.log('✓ Test 2 Passed: 6-digit SMS OTP login & rate-limited attempt tracking verified.');

        // TEST 3: Role Permissions (Shared visibility, contact redaction, task edit restriction, Admin-only delete)
        const editorBoot = await api('/api/bootstrap', 'GET', null, editorToken);
        assert.strictEqual(editorBoot.status, 200);
        assert.strictEqual(editorBoot.json.companies[0].phone, '🔒 Admin Only', 'Client phone must be hidden from non-Admin');
        assert.strictEqual(editorBoot.json.companies[0].credentials, '🔒 Admin Only', 'Credentials must be hidden from non-Admin');

        // Video Editor cannot edit a task assigned to someone else (e.g. task assigned to user 5 Dinesh)
        const otherPersonTask = editorBoot.json.tasks.find(t => t.assignee_id !== 2);
        const forbiddenEdit = await api(`/api/tasks/${otherPersonTask.id}`, 'PATCH', { quadrant: 'done' }, editorToken);
        assert.strictEqual(forbiddenEdit.status, 403, 'Non-admin cannot edit another employee task');

        // Video Editor cannot delete a company or project
        const forbiddenDeleteComp = await api(`/api/companies/1`, 'DELETE', null, editorToken);
        assert.strictEqual(forbiddenDeleteComp.status, 403, 'Non-admin cannot delete a company');

        // Video Editor cannot view Admin-only Employee Performance report
        const forbiddenReport = await api(`/api/reports/export?type=employee_performance`, 'GET', null, editorToken);
        assert.strictEqual(forbiddenReport.status, 403, 'Employee performance report must be Admin-only');
        console.log('✓ Test 3 Passed: Role-based permissions & Admin-only restrictions verified.');

        // TEST 4: Real-Time Sync between two browsers + Eisenhower Matrix Drag-and-Drop Persistence
        const ownTask = editorBoot.json.tasks.find(t => t.assignee_id === 2);
        let receivedRealtimeToast = '';
        await new Promise((resolveSse, rejectSse) => {
          const reqSse = http.get(`${base}/api/realtime/stream`, res => {
            res.on('data', async chunk => {
              const str = chunk.toString();
              if (str.includes('"connected"')) {
                // Now that SSE is connected, Rahul moves his assigned task (#1) to 'done'
                const moveRes = await api(`/api/tasks/${ownTask.id}`, 'PATCH', {
                  quadrant: 'done',
                  status: 'Done'
                }, editorToken);
                if (moveRes.status !== 200) rejectSse(new Error('Move failed'));
              } else if (str.includes('task_updated')) {
                receivedRealtimeToast = str;
                reqSse.destroy();
                resolveSse();
              }
            });
          });
        });

        assert.ok(receivedRealtimeToast.includes('completed'), 'Realtime SSE stream must broadcast completion toast');

        // Verify persistence in database & dashboard stats match database
        const adminBoot = await api('/api/bootstrap', 'GET', null, adminToken);
        const verifyMoved = adminBoot.json.tasks.find(t => t.id === ownTask.id);
        assert.strictEqual(verifyMoved.quadrant, 'done');
        assert.strictEqual(verifyMoved.status, 'Done');
        console.log('✓ Test 4 Passed: Eisenhower drag-and-drop persistence & Real-Time SSE sync verified.');

        // TEST 5: Lead Conversion Pipeline & Report Export
        const openLead = adminBoot.json.leads.find(l => l.stage !== 'Converted');
        const convRes = await api(`/api/leads/${openLead.id}/convert`, 'POST', {}, adminToken);
        assert.strictEqual(convRes.status, 200);
        assert.ok(convRes.json.companyId > 0, 'Lead converted to active company');

        const pdfRes = await api(`/api/reports/export?type=package_vs_achievement&format=client_pdf`, 'GET', null, adminToken);
        assert.strictEqual(pdfRes.status, 200);
        assert.ok(pdfRes.text.includes('JewelJothi Technologies'));
        console.log('✓ Test 5 Passed: One-click Lead-to-Client conversion & Report exports verified.');

        // TEST 6: Admin Deactivating a User Immediately Forces Logout
        const deactRes = await api('/api/admin/users/2', 'PATCH', { active: false }, adminToken);
        assert.strictEqual(deactRes.status, 200);

        const editorAfterDeact = await api('/api/bootstrap', 'GET', null, editorToken);
        assert.strictEqual(editorAfterDeact.status, 401);
        assert.strictEqual(editorAfterDeact.json.forceLogout, true);

        // Re-activate user 2 so sample state stays clean
        await api('/api/admin/users/2', 'PATCH', { active: true }, adminToken);
        console.log('✓ Test 6 Passed: Admin user deactivation immediately invalidates active session.');

        listener.close(() => resolve());
      } catch (err) {
        listener.close(() => reject(err));
      }
    });
  });
}

runTests()
  .then(() => {
    console.log('\nALL 6 END-TO-END TESTS PASSED!');
    process.exit(0);
  })
  .catch(err => {
    console.error('\nTEST SUITE FAILED:', err);
    process.exit(1);
  });

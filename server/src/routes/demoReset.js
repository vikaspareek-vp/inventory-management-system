import { createRemoteJWKSet, jwtVerify } from 'jose';
import { resetDemo } from '../resetDemo.js';

const issuer = 'https://token.actions.githubusercontent.com';
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
const repository = 'vikaspareek-vp/inventory-management-system';
const ref = 'refs/heads/main';
const workflow = repository + '/.github/workflows/reset-demo.yml@' + ref;

export async function verifyWorkflow(token, publicKeys = keys) {
  const { payload } = await jwtVerify(token, publicKeys, {
    issuer, audience: 'inventory-demo-reset-1377529848', algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'workflow_ref', 'event_name', 'run_id'],
    maxTokenAge: '5m', clockTolerance: 5,
  });
  if (payload.repository_id !== '1377529848' || payload.repository_owner_id !== '197403878' ||
      payload.ref !== ref || payload.workflow_ref !== workflow ||
      !['push', 'schedule', 'workflow_dispatch'].includes(payload.event_name)) {
    throw new Error('Unexpected GitHub Actions identity');
  }
  return { event: payload.event_name, runId: payload.run_id };
}

// The verified workflow event determines whether this is a check or a reset.
// Never take a database, operation, or inventory data from the request.
export async function handleDemoReset(req, res) {
  let run;
  try {
    const token = req.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return res.sendStatus(401);
    run = await verifyWorkflow(token);
  } catch {
    return res.sendStatus(403);
  }
  try {
    res.json(await resetDemo(run));
  } catch (error) {
    console.error('Demo reset failed', error.name, error.code);
    res.status(503).json({ message: 'Demo reset unavailable' });
  }
}

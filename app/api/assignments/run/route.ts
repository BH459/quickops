import { getDb, runAssignment } from '../../../../lib/db';
export const POST = () => Response.json(runAssignment(getDb()));

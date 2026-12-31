import SquirrelGame from '@/components/game/SquirrelGame';
import { readChallenge } from '@/lib/squirrel-game/challenge';

export default async function GamePage({ searchParams }) {
  return <SquirrelGame challenge={readChallenge(await searchParams)} />;
}

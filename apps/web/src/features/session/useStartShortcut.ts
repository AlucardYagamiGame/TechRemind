import { useNavigate } from 'react-router';
import type { ShortcutSessionInput } from '../../../../api/src/sessions/schemas.ts';
import { createShortcutSession } from '../../api.ts';
import { useSession } from './SessionContext.ts';
import type { SessionTopic } from './sessionReducer.ts';
import { useOnPage } from './useOnPage.ts';

type ShortcutKind = ShortcutSessionInput['kind'];

export function useStartShortcut() {
  const { start } = useSession();
  const navigate = useNavigate();
  const onPage = useOnPage();

  return async (kind: ShortcutKind, topics: SessionTopic[]) => {
    const { questions } = await createShortcutSession({ kind });
    if (!onPage.current) return;

    const slugs = new Set(questions.map((question) => question.topicSlug));
    start({
      mode: 'self_check',
      topics: topics.filter((topic) => slugs.has(topic.slug)),
      questions,
    });
    navigate('/session');
  };
}

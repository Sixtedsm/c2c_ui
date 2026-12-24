// The preparations of outings (v6_api c2corg_api/views/outing_preparation.py): one page to prepare an outing, behind
// one link, private until its owner shares it. Only the reading of one of them can be done without a session.
import {
  outingPreparation,
  type OutingPreparation,
  type OutingPreparationContent,
  outingPreparations,
} from './schemas';
import type { Api } from './types';

const PATH = '/outing-preparations';

export default class OutingPreparationsService {
  constructor(private api: Api) {}

  // those of the user, and those they were invited to, the last changed first
  list() {
    return this.api.getValidated(PATH, outingPreparations);
  }

  // 404 for who cannot read it, whether it exists or not
  get(token: string) {
    return this.api.getValidated(`${PATH}/${token}`, outingPreparation);
  }

  create(content: OutingPreparationContent) {
    return this.api.postValidated(PATH, outingPreparation, { content });
  }

  // 409 when somebody else changed it since that version
  update(token: string, version: number, content: OutingPreparationContent) {
    return this.api.putValidated(`${PATH}/${token}`, outingPreparation, { version, content });
  }

  // for its owner: who can read it, and the ids of the users who can edit it
  setAccess(token: string, visibility: OutingPreparation['visibility'], members: number[]) {
    return this.api.putValidated(`${PATH}/${token}/access`, outingPreparation, { visibility, members });
  }

  // for its owner: a new link, the former one no longer works
  renewLink(token: string) {
    return this.api.postValidated(`${PATH}/${token}/link`, outingPreparation);
  }

  // deleted by its owner; a member only leaves it
  remove(token: string) {
    return this.api.delete<object>(`${PATH}/${token}`);
  }
}

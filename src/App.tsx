/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import PlanificadorCurricularPage from './app/planificador/page';
import AuthGate from './auth/AuthGate';

export default function App() {
  return <AuthGate><PlanificadorCurricularPage /></AuthGate>;
}


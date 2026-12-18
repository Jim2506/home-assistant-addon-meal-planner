// Entry point: registers all views and actions (by importing them), then renders.
import { installActions, render } from './core.js';
import './views/planner.js';
import './views/collections.js';
import './views/recipe.js';
import './views/ingredients.js';
import { startSync } from './views/shopping.js';

installActions();
startSync();
render();

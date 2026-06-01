"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createStandardRouterNavigator = createStandardRouterNavigator;
exports.integrateWithRouter = integrateWithRouter;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const standard_navigation_1 = require("standard-navigation");
const core_1 = require("../react-navigation/core");
const withLayoutContext_1 = require("../layouts/withLayoutContext");
const routeInfoCache_1 = require("../global-state/routeInfoCache");
function createStandardRouterNavigator(NavigatorContent, router, options = {}) {
    return integrateWithRouter((0, standard_navigation_1.createStandardNavigator)(NavigatorContent), router, options);
}
function integrateWithRouter(navigator, router, { useOnlyUserDefinedScreens = false } = {}) {
    if (!navigator ||
        typeof navigator !== 'object' ||
        !navigator.type ||
        !navigator.version ||
        !navigator.NavigatorContent) {
        throw new Error('xyz');
    }
    if (navigator.type !== 'standard') {
        throw new Error('xyz');
    }
    if (navigator.version !== 1) {
        throw new Error('xyz');
    }
    const { NavigatorContent } = navigator;
    function Nav(props) {
        const { children, screenListeners, screenOptions, initialRouteName, ...extraProps } = props;
        const { state: builderState, descriptors: builderDescriptors, navigation, NavigationContent, } = (0, core_1.useNavigationBuilder)(router, { id: undefined, ...props });
        const actions = (0, react_1.useMemo)(() => ({
            back: () => {
                navigation.dispatch({ type: 'GO_BACK' });
            },
            navigate: (name, params) => {
                navigation.dispatch({
                    type: 'NAVIGATE',
                    payload: { name, params },
                });
            },
        }), [navigation]);
        const descriptors = (0, react_1.useMemo)(() => {
            return Object.fromEntries(Object.entries(builderDescriptors).map(([key, descriptor]) => [
                key,
                {
                    options: descriptor.options,
                    render: descriptor.render,
                },
            ]));
        }, [builderDescriptors]);
        const emitter = (0, react_1.useMemo)(() => ({
            emit(options) {
                // `navigation.emit` constrains the event name to `Extract<keyof EventMap, string>`,
                // but `NavigatorEventMap extends Record<string, …>` already guarantees string keys.
                const result = navigation.emit(options);
                const baseEvent = {
                    type: options.type,
                    data: options.data,
                    target: options.target,
                };
                const extra = 'defaultPrevented' in result
                    ? {
                        defaultPrevented: result.defaultPrevented,
                        preventDefault: result.preventDefault,
                    }
                    : {};
                return { ...baseEvent, ...extra };
            },
        }), [navigation]);
        // TODO(@ubax): move route info to state - https://linear.app/expo/issue/ENG-21483/refactor-state-to-include-all-route-info-information
        const currentState = (0, core_1.useStateForPath)();
        const buildHref = (0, react_1.useCallback)((route) => {
            const state = {
                routes: [
                    {
                        name: route.name,
                        params: route.params,
                    },
                ],
            };
            const addState = (parent) => {
                const parentRoute = parent?.routes[0];
                if (parentRoute) {
                    return {
                        routes: [
                            {
                                ...parentRoute,
                                state: addState(parentRoute.state),
                            },
                        ],
                    };
                }
                return state;
            };
            return (0, routeInfoCache_1.getCachedRouteInfo)(addState(currentState)).pathnameWithParams;
        }, [currentState]);
        const state = (0, react_1.useMemo)(() => ({
            index: builderState.index,
            routes: builderState.routes.map((route) => ({
                href: buildHref(route),
                key: route.key,
                name: route.name,
                params: route.params,
            })),
        }), [builderState]);
        // TODO(@ubax): https://linear.app/expo/issue/ENG-21485/simplify-react-navigation-types
        return ((0, jsx_runtime_1.jsx)(NavigationContent, { children: (0, jsx_runtime_1.jsx)(NavigatorContent, { ...extraProps, actions: actions, descriptors: descriptors, emitter: emitter, state: state }) }));
    }
    return (0, withLayoutContext_1.withLayoutContext)(Nav, undefined, useOnlyUserDefinedScreens);
}
//# sourceMappingURL=index.js.map
import React, { useCallback, useMemo } from 'react';
import {
  createStandardNavigator,
  type NavigatorArgs,
  type NavigatorDescriptor,
  type NavigatorEventMapBase,
  type NavigatorRoute,
} from 'standard-navigation';
import {
  useNavigationBuilder,
  useStateForPath,
  type DefaultRouterOptions,
  type NavigationAction,
  type NavigationRoute,
  type NavigationState,
  type ParamListBase,
  type RouterFactory,
  type ScreenListeners,
} from '../react-navigation/core';
import { withLayoutContext } from '../layouts/withLayoutContext';
import type { FocusedRouteState } from '../react-navigation/core/NavigationFocusedRouteStateContext';
import { getCachedRouteInfo } from '../global-state/routeInfoCache';
import type { GoBackAction, NavigateAction } from '../react-navigation/routers/CommonActions';

export interface StandardRouterNavigatorOptions {
  /**
   * If true, only screens whose names are declared as direct children of the
   * navigator (e.g. `<NativeTabs.Trigger />`) are rendered. Matched-but-not-declared
   * routes are filtered out. Required for tab-style navigators.
   */
  useOnlyUserDefinedScreens?: boolean;
}

export function createStandardRouterNavigator<
  State extends NavigationState,
  NavigatorOptions extends {},
  NavigatorEventMap extends NavigatorEventMapBase,
  NavigatorActions extends NavigationAction,
  NavigatorProps extends object = {},
  RouterOptions extends DefaultRouterOptions = DefaultRouterOptions,
>(
  NavigatorContent: Parameters<
    typeof createStandardNavigator<NavigatorOptions, NavigatorEventMap, NavigatorProps>
  >[0],
  router: RouterFactory<State, NavigatorActions | StandardNavigationAction, RouterOptions>,
  options: StandardRouterNavigatorOptions = {}
) {
  return integrateWithRouter<
    State,
    NavigatorOptions,
    NavigatorEventMap,
    NavigatorActions,
    NavigatorProps,
    RouterOptions
  >(
    createStandardNavigator<NavigatorOptions, NavigatorEventMap, NavigatorProps>(NavigatorContent),
    router,
    options
  );
}

export type StandardNavigationAction = NavigateAction | GoBackAction;

// TODO(@ubax): remove this once we add route info to router state
// https://linear.app/expo/issue/ENG-21483/refactor-state-to-include-all-route-info-information
type NavigatorRouteWithoutHref = Omit<NavigatorRoute, 'href'>;

export interface DefaultRouterNavigationProps<
  State extends NavigationState,
  ScreenOptions extends {},
  NavigatorEventMap extends NavigatorEventMapBase,
  Navigation,
> {
  children: React.ReactNode;

  /**
   * Event listeners for all the screens in the navigator.
   */
  screenListeners?:
    | ScreenListeners<State, NavigatorEventMap>
    | ((props: {
        route: NavigatorRouteWithoutHref;
        navigation: Navigation;
      }) => ScreenListeners<State, NavigatorEventMap>);

  /**
   * Default options for all screens under this navigator.
   */
  screenOptions?:
    | ScreenOptions
    | ((props: {
        route: NavigatorRouteWithoutHref;
        navigation: Navigation;
        theme: ReactNavigation.Theme;
      }) => ScreenOptions);

  // TODO(@ubax): rename and refactor this to cover the protected route case (maybe add similar prop to unstable_settings)
  // unstable_routeNamesChangeBehavior?: 'firstMatch' | 'lastUnhandled';
}

export function integrateWithRouter<
  State extends NavigationState,
  NavigatorOptions extends {},
  NavigatorEventMap extends NavigatorEventMapBase,
  NavigatorActions extends NavigationAction,
  NavigatorProps extends object = {},
  RouterOptions extends DefaultRouterOptions = DefaultRouterOptions,
>(
  navigator: ReturnType<
    typeof createStandardNavigator<NavigatorOptions, NavigatorEventMap, NavigatorProps>
  >,
  router: RouterFactory<State, NavigatorActions | StandardNavigationAction, RouterOptions>,
  { useOnlyUserDefinedScreens = false }: StandardRouterNavigatorOptions = {}
) {
  type CurrentNavigatorArgsType = NavigatorArgs<NavigatorOptions, NavigatorEventMap>;
  type DefaultProps = DefaultRouterNavigationProps<State, NavigatorOptions, NavigatorEventMap, any>;

  type NavProps = NavigatorProps & DefaultProps & RouterOptions;
  type EmitOptions<EventName extends keyof NavigatorEventMap> = Parameters<
    CurrentNavigatorArgsType['emitter']['emit']
  >[0] & { type: EventName };
  type EmitResult<EventName extends keyof NavigatorEventMap> = ReturnType<
    CurrentNavigatorArgsType['emitter']['emit']
  > & { type: EventName };
  if (
    !navigator ||
    typeof navigator !== 'object' ||
    !navigator.type ||
    !navigator.version ||
    !navigator.NavigatorContent
  ) {
    throw new Error('xyz');
  }
  if (navigator.type !== 'standard') {
    throw new Error('xyz');
  }
  if (navigator.version !== 1) {
    throw new Error('xyz');
  }
  const { NavigatorContent } = navigator;

  function Nav(props: NavProps) {
    const { children, screenListeners, screenOptions, initialRouteName, ...extraProps } = props;
    const {
      state: builderState,
      descriptors: builderDescriptors,
      navigation,
      NavigationContent,
    } = useNavigationBuilder<State, RouterOptions, {}, NavigatorOptions, NavigatorEventMap>(
      router,
      { id: undefined, ...props }
    );

    const actions = useMemo<CurrentNavigatorArgsType['actions']>(
      () => ({
        back: () => {
          navigation.dispatch({ type: 'GO_BACK' } satisfies StandardNavigationAction);
        },
        navigate: (name, params) => {
          navigation.dispatch({
            type: 'NAVIGATE',
            payload: { name, params },
          } satisfies StandardNavigationAction);
        },
      }),
      [navigation]
    );
    const descriptors = useMemo<CurrentNavigatorArgsType['descriptors']>(() => {
      return Object.fromEntries(
        Object.entries(builderDescriptors).map<[string, NavigatorDescriptor<NavigatorOptions>]>(
          ([key, descriptor]) => [
            key,
            {
              options: descriptor.options,
              render: descriptor.render,
            },
          ]
        )
      );
    }, [builderDescriptors]);
    const emitter = useMemo<CurrentNavigatorArgsType['emitter']>(
      () => ({
        emit<EventName extends keyof NavigatorEventMap>(
          options: EmitOptions<EventName>
        ): EmitResult<EventName> {
          // `navigation.emit` constrains the event name to `Extract<keyof EventMap, string>`,
          // but `NavigatorEventMap extends Record<string, …>` already guarantees string keys.
          const result = navigation.emit(
            options as unknown as Parameters<typeof navigation.emit>[0]
          );
          const baseEvent = {
            type: options.type,
            data: options.data,
            target: options.target,
          };
          const extra =
            'defaultPrevented' in result
              ? {
                  defaultPrevented: result.defaultPrevented,
                  preventDefault: result.preventDefault,
                }
              : {};
          return { ...baseEvent, ...extra } as EmitResult<EventName>;
        },
      }),
      [navigation]
    );
    // TODO(@ubax): move route info to state - https://linear.app/expo/issue/ENG-21483/refactor-state-to-include-all-route-info-information
    const currentState = useStateForPath();
    const buildHref = useCallback(
      (route: NavigationRoute<ParamListBase, string>) => {
        const state: FocusedRouteState = {
          routes: [
            {
              name: route.name,
              params: route.params,
            },
          ],
        };
        const addState = (parent: FocusedRouteState | undefined): FocusedRouteState => {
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
        return getCachedRouteInfo(addState(currentState)).pathnameWithParams;
      },
      [currentState]
    );
    const state = useMemo<CurrentNavigatorArgsType['state']>(
      () => ({
        index: builderState.index,
        routes: builderState.routes.map<CurrentNavigatorArgsType['state']['routes'][number]>(
          (route) => ({
            href: buildHref(route),
            key: route.key,
            name: route.name,
            params: route.params,
          })
        ),
      }),
      [builderState]
    );

    // TODO(@ubax): https://linear.app/expo/issue/ENG-21485/simplify-react-navigation-types
    return (
      <NavigationContent>
        <NavigatorContent
          {...(extraProps as unknown as NavigatorProps)}
          actions={actions}
          descriptors={descriptors}
          emitter={emitter}
          state={state}
        />
      </NavigationContent>
    );
  }
  return withLayoutContext(Nav, undefined, useOnlyUserDefinedScreens);
}

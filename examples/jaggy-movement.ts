// A plugin code to make jaggy movement from a smooth movement node
class PluginImpl {
  @Param<number>("interval")
  interval!: number;

  execute = () => {
    var name: string | null = null;
    var ctx = getT3Context();
    for (var node of ctx.nodeSelectDataset) {
      if (!(node instanceof TrackEdgeNode)) continue;
      name = node.track.name.value;
      var isLeft = node.isLeft;
      var nextTime = node.getNextTime();
      var positions = new Map<number, number>();
      for (var i = node.time.milli; i < nextTime.milli; i += this.interval) {
        var position = isLeft
          ? node.track.movement.getLeftPosition(new T3Time(i))
          : node.track.movement.getRightPosition(new T3Time(i));
        positions.set(i, position);
      }
      if (node.track.movement instanceof TrackEdgeMovementWrapper) {
        for (var [time, position] of positions) {
          node.track.movement.set(
            new T3Time(time),
            new EaseMoveItem(position, Eases.Unmove),
            isLeft,
          );
        }
      }
    }

    ctx.commit();
    ctx.showHeader({ en: String(name) }, LogType.Success);
  };
}

export default new PluginImpl();

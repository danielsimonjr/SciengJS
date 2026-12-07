kind: Changed

The E_TIMEOUT of a page capture now tells a slow start from a stalled step. Its message gives the time of each step that ended before the step at the deadline. It gives the time that the capture ran and the time that was left when it began. It gives how late the timer fired. It also gives the start of the browser. The start gives the time from the launch to the port and the time from the port to the open socket. It also gives the state of the browser. The time limits do not change.

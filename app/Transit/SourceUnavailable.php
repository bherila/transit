<?php

namespace App\Transit;

use RuntimeException;

/** A feed could not be fetched. The message never holds the URL, which may carry an API key. */
final class SourceUnavailable extends RuntimeException {}
